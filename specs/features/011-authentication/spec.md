# 011 — Authentication · Spec

- **Estado:** Implementada
- **Fase:** 3 — Backend Integration

## 1. Objetivo

Que cada jugador tenga su propia cuenta: registrarse con email y contraseña, iniciar y cerrar sesión, y que la API sepa quién hace cada petición con **JSON Web Tokens**, en lugar del usuario por defecto ("Alex"). Cada jugador ve y modifica solo sus datos. La feature sigue las buenas prácticas de seguridad actuales (OWASP): contraseñas con hash lento, access token corto en memoria, refresh token rotado en una cookie `httpOnly`, límite de intentos y ningún secreto expuesto al navegador. Además, el jugador puede cambiar su contraseña y cerrar todas sus sesiones.

## 2. Contexto

Desde la 009 la API (`apps/api`) guarda los datos en MongoDB y todos sus modelos llevan `userId`. Como no hay autenticación, el middleware `currentUser` pone en `req.userId` el usuario por defecto, que la API crea si la base no tiene ninguno (`ensureDefaultUser`, `defaultUserId`). Los servicios ya reciben el `userId` y filtran por él, así que la 011 cambia **de dónde sale** ese id, no las reglas de negocio. Desde la 010 la web llega a la API por el proxy de Vite (un solo origen, sin CORS), lo que permite usar cookies `SameSite=Strict` sin configuración adicional.

`architecture.md` §6 #9 deja pendiente el método de autenticación ("sesión con cookie, JWT u OAuth"); esta spec lo decide (ver §10) y, al aprobarla, se recoge en un ADR nuevo (ADR-004).

Situación actual relevante:

- `User` (`contracts`) tiene `id`, `displayName`, `avatarUrl?`, `preferences` y `createdAt`; no hay email ni contraseña.
- La web no tiene rutas públicas: todas cuelgan de `AppLayout`. `LocaleGate` espera al usuario (`getCurrentUser`) para saber su idioma y, si no puede leerlo, usa el del navegador.
- El cliente HTTP (`services/http/client.ts`) convierte los errores de la API en `ServiceError` (`ApiErrorCode | 'network'`).
- La semilla (`npm run seed -w @game-journal/api`) carga los datos de ejemplo para el usuario por defecto y se niega a correr en producción.
- Los tests de la API usan el usuario por defecto (`defaultUser()` en `test/api.ts`), y el test de contrato ejecuta los servicios HTTP de la web contra la API real.

## 3. User stories

- Como jugador nuevo, quiero crear una cuenta con mi email, una contraseña y mi nombre, para empezar mi diario.
- Como jugador, quiero iniciar sesión con mi email y mi contraseña y volver a la página que quería ver.
- Como jugador, quiero seguir con la sesión abierta al recargar la página o volver otro día (dentro de un plazo), sin escribir la contraseña cada vez.
- Como jugador, quiero cerrar sesión, y que nadie pueda seguir usando mi sesión en ese navegador.
- Como jugador, quiero cambiar mi contraseña desde el Perfil, y que las sesiones abiertas en otros dispositivos se cierren.
- Como jugador, quiero cerrar todas mis sesiones de una vez si creo que alguien más ha entrado en mi cuenta.
- Como jugador, quiero que mis entradas, juegos, marcapáginas e idioma solo los vea yo.
- Como jugador, quiero mensajes claros cuando me equivoco al escribir el email o la contraseña, o cuando mi sesión ha caducado.
- Como desarrollador, quiero una cuenta de demostración con los datos de ejemplo para probar la app en desarrollo.
- Como desarrollador, quiero que un atacante no pueda adivinar contraseñas a base de intentos, robar los tokens desde JavaScript ni falsificarlos.

## 4. Requisitos funcionales

### Cuentas

**RF-1 Registro.** `POST /api/v1/auth/register` con `email`, `password` y `displayName` crea una cuenta y deja la sesión iniciada (RF-5). Validación en `contracts` (Zod):
- `email`: formato de email válido; se guarda **normalizado** (sin espacios a los lados y en minúsculas) y es único.
- `password`: longitud mínima y máxima de RF-3; no se recorta ni se transforma.
- `displayName`: obligatorio, recortado, de 1 a un máximo fijado en el plan.

Un email ya registrado se rechaza con un código propio (`email_taken`, 409). Esto deja saber si un email tiene cuenta; se acepta porque evitarlo exige verificar el email por correo (fuera de alcance), y lo mitiga el límite de intentos del registro (RF-15).

**RF-2 Inicio de sesión.** `POST /api/v1/auth/login` con `email` y `password`. Si son correctos, inicia la sesión (RF-5). Si el email no existe o la contraseña no coincide, responde **el mismo error** (`invalid_credentials`, 401) con el mismo mensaje y un tiempo de respuesta comparable (se calcula un hash aunque el email no exista), para no revelar qué emails tienen cuenta.

**RF-3 Contraseñas.**
- Entre **12** y 128 caracteres; se admite cualquier carácter Unicode, incluidos espacios.
- Debe incluir al menos **una letra mayúscula, una letra minúscula y un símbolo**. Mayúscula y minúscula son letras Unicode de esas categorías (`\p{Lu}`, `\p{Ll}`, así que `Ñ` o `É` cuentan); símbolo es cualquier carácter que no sea letra, dígito ni espacio en blanco (`!`, `#`, `€`, `_`, un emoji…). No se exigen dígitos. Sin caducidad periódica.
- La regla vive en `contracts` (una sola función y un esquema de Zod), y la usan la API, el registro y el cambio de contraseña de la web. Cada requisito incumplido se identifica por separado en `details`, para que el formulario diga cuál falta.
- Se guardan solo como **hash Argon2id**, con sal por contraseña y como mínimo los parámetros recomendados por OWASP (fijados en el plan). La contraseña nunca se guarda, se registra en logs ni se devuelve.
- La comparación de hashes es de tiempo constante.

**RF-4 Cambiar la contraseña.** Desde el Perfil, con la contraseña actual y la nueva (`POST /api/v1/auth/password`, requiere sesión). Si la actual es incorrecta → `invalid_credentials`. Al cambiarla, se cierran **todas las demás sesiones** del usuario (RF-9); la sesión actual sigue abierta con tokens nuevos.

### Tokens y sesión

**RF-5 Iniciar sesión emite dos tokens.**
- **Access token:** JWT firmado, de **15 minutos**, que la API devuelve en el cuerpo de la respuesta. La web lo guarda **solo en memoria** (nunca en `localStorage`, `sessionStorage` ni cookies accesibles desde JavaScript) y lo envía en la cabecera `Authorization: Bearer <token>`.
- **Refresh token:** valor aleatorio opaco de al menos 256 bits generado con un CSPRNG, enviado en una cookie `httpOnly`, `Secure`, `SameSite=Strict`, con `Path` limitado a las rutas de autenticación (`/api/v1/auth`). Caduca a los **7 días** y cada renovación (RF-7) vuelve a contar los 7 días: **no hay caducidad absoluta**, así que mientras el jugador use la app al menos una vez cada 7 días no vuelve a escribir la contraseña. La base guarda solo su **hash**, nunca el valor.

Cada inicio de sesión (registro o login) crea una **sesión** en la base (colección nueva) con el usuario, el hash del refresh token vigente, su caducidad y la fecha de creación. Las sesiones caducadas se borran solas (índice TTL).

**RF-6 JWT.** El access token:
- Se firma con un algoritmo fijado en el plan (Suposición: HS256 con un secreto de al menos 256 bits leído de la variable de entorno `JWT_SECRET`). La API **solo acepta ese algoritmo** (rechaza `none` y cualquier otro), y comprueba firma, `exp`, `iss` y `aud`.
- Contiene lo mínimo: `sub` (id del usuario), `sid` (id de la sesión), `iat`, `exp`, `iss`, `aud`. Ni email ni datos personales.
- `JWT_SECRET` es obligatoria: sin ella, o si es demasiado corta, la API no arranca (`config/env.ts`) y el error nombra la variable sin mostrar su valor. Va en `.env.example` con instrucciones para generarla, nunca en el repositorio.

**RF-7 Renovar la sesión.** `POST /api/v1/auth/refresh` lee la cookie y, si el refresh token corresponde a una sesión vigente, devuelve un access token nuevo y **rota** el refresh token (cookie nueva; el anterior deja de valer). Si el refresh token no existe, ha caducado o pertenece a una sesión cerrada → `unauthorized` (401) y la cookie se borra.

**RF-8 Detección de reutilización.** Si llega un refresh token **ya rotado** de una sesión vigente (señal de robo), la API cierra esa sesión entera y responde `unauthorized`. Para no cerrar la sesión por error cuando dos pestañas renuevan a la vez, el plan define un margen breve en el que el token anterior aún se acepta (ver Caso límite "dos pestañas").

**RF-9 Cerrar sesión.**
- `POST /api/v1/auth/logout`: cierra la sesión actual (la borra de la base) y borra la cookie. Responde con éxito aunque no hubiera sesión (idempotente).
- `POST /api/v1/auth/logout-all` (requiere sesión): cierra **todas** las sesiones del usuario, incluida la actual.

**RF-10 Revocación inmediata.** Un access token cuya sesión (`sid`) ya no existe deja de valer **en la siguiente petición**, no al caducar: tras cerrar sesión, cerrar todas o cambiar la contraseña, los access tokens anteriores reciben `unauthorized`. Para ello la API comprueba **en cada petición autenticada** que la sesión `sid` sigue abierta y pertenece a `sub` (una consulta por índice).

**RF-11 Respuestas de autenticación.** Las respuestas de `/auth/*` llevan `Cache-Control: no-store`. Las de registro, login y refresh devuelven `{ accessToken, user }` (el `User` de `contracts`), para que la web no necesite otra petición.

### Protección de la API

**RF-12 Middleware de autenticación.** `currentUser` se sustituye por un middleware que valida el access token y pone en `req.userId` el `sub`. Todas las rutas de `/api/v1` lo exigen salvo `health`, `auth/register`, `auth/login`, `auth/refresh` y `auth/logout`. Sin token, con un token inválido, caducado o de una sesión cerrada → `unauthorized` (401), sin detalles de por qué.

**RF-13 Aislamiento de datos.** Un usuario no puede leer, modificar, eliminar ni restaurar juegos, entradas o marcapáginas de otro: la API responde `not_found` (como con un id inexistente), sin revelar que el recurso existe. Las reglas de unicidad (un título de juego, una entrada por juego, los 8 marcapáginas) se aplican **por usuario**.

**RF-14 Fin del usuario por defecto.** Desaparecen `ensureDefaultUser`, `defaultUserId` y `DEFAULT_DISPLAY_NAME`: la API ya no crea usuarios por su cuenta.

**RF-15 Límite de intentos.** Login, registro, refresh y cambio de contraseña tienen límite de peticiones (rate limiting). Superarlo responde `rate_limited` (429) con la cabecera `Retry-After`. Los límites concretos se fijan en el plan (Suposición: en el login, pocos fallos por combinación de IP y email en una ventana de 15 minutos, más un límite más alto por IP). El límite no bloquea la cuenta (para que un atacante no pueda dejar fuera al jugador); solo frena al que lo supera.

**RF-16 Protección CSRF.** El refresh token solo viaja con `SameSite=Strict` y a las rutas `/api/v1/auth`. Las rutas que usan la cookie (`refresh`, `logout`) exigen además una defensa adicional que el plan concreta (p. ej. comprobar `Origin`/`Sec-Fetch-Site` o una cabecera personalizada que un formulario de otro sitio no puede enviar). Las demás rutas usan la cabecera `Authorization`, que el navegador no envía por su cuenta.

**RF-17 Errores nuevos.** `API_ERROR_CODES` (`contracts`) gana `unauthorized` (401), `invalid_credentials` (401), `email_taken` (409) y `rate_limited` (429). Los mensajes no incluyen datos del usuario ni del token. Los logs de la API nunca contienen contraseñas, tokens, cookies ni cabeceras `Authorization`.

### Web

**RF-18 Servicio de autenticación.** Nueva interfaz `AuthService` en `services/types.ts` (`register`, `login`, `logout`, `logoutAll`, `changePassword`, `restoreSession`), con su implementación HTTP y su implementación mock **solo para los tests**. Las vistas no conocen los tokens: el access token vive dentro de los servicios HTTP.

**RF-19 Renovación transparente.** Cuando una petición de los servicios HTTP recibe `unauthorized`, el cliente renueva la sesión (RF-7) **una sola vez** y repite la petición. Si varias peticiones fallan a la vez, se hace **una única** renovación compartida. Si la renovación falla, la sesión se da por terminada y la app lleva al inicio de sesión (RF-21). El cliente puede renovar antes de que el access token caduque (detalle en el plan).

**RF-20 Pantallas de inicio de sesión y registro.** Rutas públicas `/login` y `/register`, fuera del layout con navegación, con el estilo Cozy Scrapbook:
- `/login`: email y contraseña, botón "Iniciar sesión" y enlace a "Crear una cuenta".
- `/register`: nombre, email, contraseña (con los requisitos de RF-3 indicados junto al campo, y marcados como cumplidos o no mientras se escribe, sin depender solo del color) y enlace a "Ya tengo cuenta".
- Errores de validación junto a cada campo; `invalid_credentials`, `email_taken`, `rate_limited` y los de red/servidor como mensaje del formulario. El botón está deshabilitado y muestra que trabaja mientras se envía. La contraseña conserva el foco en el formulario tras un error y no se borra el email.
- Textos en `es.ts` y `en.ts` (exactos en el plan). Estas pantallas siguen el idioma del navegador (no hay usuario del que leer la preferencia).

**RF-21 Rutas protegidas.** Todas las rutas actuales (`/`, `/journal`, `/collection`, `/collection/:gameId`, `/profile`, 404) exigen sesión. Al cargar la app, la web intenta recuperar la sesión con el refresh token (`restoreSession`) mostrando "Cargando…":
- Si lo consigue, muestra la ruta pedida.
- Si no, lleva a `/login` recordando el destino (ruta y consulta), y tras iniciar sesión vuelve a él. Un destino que no sea una ruta interna de la app se ignora (se va a `/`), para evitar redirecciones abiertas.
- Con sesión iniciada, `/login` y `/register` llevan a `/`.

**RF-22 Sesión caducada a mitad de uso.** Si la sesión termina mientras el jugador usa la app (RF-19), la app lleva a `/login` con el aviso "Tu sesión ha caducado. Vuelve a iniciar sesión." y recuerda la ruta. Si había un borrador sin guardar en el libro, la confirmación de salida de `useUnsavedChangesGuard` sigue aplicándose (ver Caso límite).

**RF-23 Perfil.** El Perfil gana una sección "Cuenta" con:
- el email de la cuenta (`User.email`, que el tipo `User` de `contracts` gana; solo lo recibe el propio usuario);
- "Cambiar contraseña" (RF-4): contraseña actual, nueva (con los mismos requisitos visibles que el registro) y confirmación, con su mensaje de éxito o error;
- "Cerrar sesión" (RF-9, la actual) y "Cerrar todas las sesiones" (con `ConfirmDialog`, porque también cierra esta).

Tras cerrar sesión (una o todas), la app va a `/login` y no queda nada del usuario en memoria (datos cargados, idioma: se vuelve al del navegador).

**RF-24 Idioma.** Al iniciar sesión, `LocaleGate` aplica la preferencia de idioma del usuario (008), como hoy; antes de iniciar sesión, el del navegador.

### Datos de desarrollo y tests

**RF-25 Cuenta de demostración.** La semilla crea (o recrea) una cuenta de demostración con los datos de ejemplo, con un email y una contraseña de desarrollo documentados en el README y en `.env.example` (valores concretos en el plan). Sigue negándose a correr en producción. Los datos que haya hoy en la base de desarrollo para el usuario por defecto no se migran: se descartan al volver a sembrar.

**RF-26 Tests.** Los tests de la API dejan de usar el usuario por defecto: un helper crea un usuario con su sesión y da su access token. El test de contrato (010, RF-15) se amplía con el registro, el inicio de sesión, la renovación, el cierre de sesión y el aislamiento entre dos usuarios. Los tests de la web siguen sin red, con el mock, que también implementa `AuthService`.

## 5. Requisitos no funcionales

- **Seguridad (OWASP ASVS nivel 1 como referencia):** contraseñas con hash lento y sal (RF-3); access token solo en memoria; refresh token solo en cookie `httpOnly`/`Secure`/`SameSite=Strict`, rotado y guardado con hash; secretos solo en `.env`, validados al arrancar y nunca en logs ni en respuestas; algoritmo del JWT fijado; mensajes de error que no revelan si un email existe al iniciar sesión; límite de intentos; `Cache-Control: no-store`; `helmet` se mantiene. Ningún secreto llega al bundle de la web.
- **Privacidad:** el JWT no lleva datos personales. Las respuestas no incluyen `passwordHash` ni campos internos (`expectNoInternalFields`).
- **Accesibilidad:** formularios con `label`, errores asociados con `aria-describedby` y anunciados, `autocomplete` correcto (`email`, `current-password`, `new-password`, `name`), foco al primer campo con error, un `h1` por vista y `useDocumentTitle`. Todo usable con teclado. Los gestores de contraseñas deben poder rellenar los formularios.
- **Arquitectura:** las vistas solo conocen `AuthService` y los hooks; los servicios de la API no importan Express; las reglas de autenticación se prueban sin HTTP. ADR-001 sigue aplicando (las vistas existentes no cambian por la autenticación, salvo el Perfil y el arranque de la app).
- **Dependencias:** justificadas en el plan y preferentemente de la plataforma (`node:crypto` para la aleatoriedad y los hashes SHA-256 de los refresh tokens). Necesarias: una librería de Argon2id, una de JWT bien mantenida y una de rate limiting.
- **Rendimiento:** el hash de contraseña tarda lo que recomiendan los parámetros de OWASP (orden de cientos de ms), solo en registro, login y cambio de contraseña. En el resto de peticiones, la comprobación de sesión (RF-10) es una consulta por índice.
- **Calidad:** `build`, `typecheck`, `lint`, `test` y `prettier --check` en verde desde la raíz.

## 6. Criterios de aceptación

1. Registrarse con datos válidos crea la cuenta, inicia la sesión y lleva al Dashboard con el nombre elegido; la cuenta empieza sin juegos ni entradas (test + checklist manual).
2. Registrarse con un email ya usado (aunque cambien mayúsculas o espacios) devuelve `email_taken`; con un email inválido, una contraseña de menos de 12 o más de 128 caracteres, una contraseña sin mayúscula, sin minúscula o sin símbolo, o sin nombre, devuelve `invalid` con el campo y el requisito incumplido en `details` (tests de la regla en `contracts` y de la API).
3. La base guarda solo el hash Argon2id de la contraseña (con los parámetros del plan) y solo el hash del refresh token; ninguna respuesta de la API los incluye (tests).
4. Iniciar sesión con un email inexistente y con una contraseña incorrecta producen la misma respuesta `invalid_credentials` (tests).
5. La respuesta de login/registro trae `accessToken` y `user`, y una cookie de refresh con `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/v1/auth` y caducidad; lleva `Cache-Control: no-store` (tests).
6. Un JWT con otra firma, otro algoritmo (incluido `none`), caducado, o con otro `iss`/`aud` recibe `unauthorized` (tests).
7. `refresh` con una cookie válida devuelve un access token nuevo y rota la cookie; con la cookie anterior (fuera del margen de RF-8) cierra la sesión y devuelve `unauthorized`; sin cookie o con una caducada, `unauthorized` (tests).
8. Tras `logout`, el refresh token y los access tokens de esa sesión dejan de valer; tras `logout-all` o cambiar la contraseña, los de todas las sesiones afectadas también (tests).
9. Cambiar la contraseña con la actual incorrecta devuelve `invalid_credentials`; con éxito, la contraseña nueva sirve para iniciar sesión y la anterior no (tests).
10. Todas las rutas de `/api/v1` salvo las públicas de RF-12 devuelven `unauthorized` sin token (test que recorre las rutas).
11. Con dos usuarios, ninguno puede listar, leer, editar, eliminar ni restaurar juegos, entradas o marcapáginas del otro (`not_found`), y cada uno puede tener un juego con el mismo título que el otro (tests).
12. Superar el límite de intentos de login devuelve `rate_limited` con `Retry-After`, sin bloquear la cuenta para siempre (tests).
13. La API no arranca sin `JWT_SECRET` o con uno demasiado corto, y el error no muestra el valor (tests).
14. En la web, sin sesión, cualquier ruta lleva a `/login`; tras iniciar sesión vuelve a la ruta pedida con su consulta; un destino externo (`//evil.example`, `https://…`) lleva a `/` (tests).
15. Al recargar la página con una sesión vigente, la app recupera la sesión sin pedir la contraseña (checklist manual).
16. Con el access token caducado, la siguiente petición se renueva sola y la vista no muestra error; varias peticiones a la vez hacen una sola renovación (tests de los servicios HTTP con `fetch` simulado).
17. Si la renovación falla, la app lleva a `/login` con el aviso de sesión caducada (tests).
18. El access token no aparece en `localStorage`, `sessionStorage` ni en `document.cookie` (test + checklist manual con las herramientas del navegador).
19. El Perfil muestra la sección "Cuenta" con el email del usuario y permite cambiar la contraseña, cerrar sesión y cerrar todas las sesiones (esta, con confirmación); tras cerrar sesión no se ven datos del usuario anterior (tests).
20. Los formularios cumplen los requisitos de accesibilidad del §5 (tests de etiquetas, errores y foco; checklist manual con teclado y gestor de contraseñas).
21. Todos los textos nuevos existen en `es.ts` y `en.ts`; las pantallas de login y registro siguen el idioma del navegador y, tras iniciar sesión, se aplica la preferencia del usuario (tests).
22. La semilla crea la cuenta de demostración con los datos de ejemplo y se puede iniciar sesión con las credenciales documentadas (checklist manual).
23. El test de contrato cubre registro, login, renovación, cierre de sesión y aislamiento entre dos usuarios, y pasa con `npm test` (test).
24. Los logs de la API no contienen contraseñas, tokens ni cookies (revisión del código + test del manejador de errores).
25. `npm run build`, `npm run typecheck`, `npm run lint`, `npm test` y `npx prettier --check .` pasan desde la raíz.

## 7. Casos límite

- **Dos pestañas abiertas** renuevan a la vez con el mismo refresh token → dentro del margen de RF-8 ambas siguen con sesión; fuera de él se trata como reutilización.
- **Varias peticiones** reciben `unauthorized` a la vez en la misma pestaña → una sola renovación y todas se repiten (RF-19).
- **Reloj del cliente desajustado** → la validez del token la decide la API; la web no confía en su reloj para dar el token por bueno.
- **Sesión caducada con un borrador sin guardar** en el libro → antes de ir a `/login` se pide confirmación como en cualquier salida; si el jugador se queda, el siguiente guardado fallará con `unauthorized` y su mensaje de error de guardado (el borrador no se pierde mientras siga en la página). Detalle en el plan.
- **Cerrar sesión con la API parada** → la web borra igualmente su estado y va a `/login`; la sesión en el servidor caducará sola.
- **Email con mayúsculas o espacios** (`  Alex@Example.com `) → se trata igual que `alex@example.com` al registrarse y al iniciar sesión.
- **Contraseña con espacios, emojis o caracteres no latinos** → se acepta tal cual si cumple RF-3 (un emoji o `€` cuentan como símbolo, `É` como mayúscula; un espacio no cuenta como símbolo). La longitud se cuenta en caracteres, no en bytes; el plan fija si se normaliza Unicode (p. ej. NFC) antes del hash.
- **Contraseña que solo usa letras sin mayúsculas/minúsculas** (p. ej. chino o japonés) → no cumple RF-3 sin al menos una mayúscula y una minúscula; es una consecuencia aceptada de la regla de composición.
- **Cuenta de demostración** → su contraseña también cumple RF-3.
- **Contraseña muy larga** (más de 128 caracteres, o un cuerpo enorme) → `invalid`, sin calcular el hash; el límite de `express.json` sigue aplicando.
- **Registro simultáneo con el mismo email** → solo uno lo consigue; el otro recibe `email_taken` (índice único).
- **Usuario borrado de la base** con un token vigente → `unauthorized` (la sesión ya no tiene usuario).
- **`JWT_SECRET` cambiado** → todos los access tokens dejan de valer; la web renueva con el refresh token (que no depende del secreto) y sigue.
- **Refresh token manipulado** o de otra base → `unauthorized`.
- **Desarrollo sobre `http://localhost`** → los navegadores aceptan cookies `Secure` en `localhost`; el plan comprueba que el proxy de Vite las pasa bien (la cookie es del origen de la web).
- **Destino de vuelta** con `/login` o `/register` → se va a `/`, sin bucles.
- **Rate limiting tras el proxy** → la IP del cliente se obtiene de forma fiable (configuración de `trust proxy` en el plan) y no se puede falsificar con cabeceras.
- **Datos guardados antes de la 011** para el usuario por defecto → no se migran (RF-25).

## 8. Dependencias

- Features 009 y 010 implementadas (API, proxy de Vite, test de contrato).
- Docker Desktop con el MongoDB local para la checklist manual.
- Dependencias nuevas, a justificar en el plan (constitución §6): librería de JWT, librería de rate limiting y, según el algoritmo de hash elegido, su librería. Parseo de cookies con una librería o a mano (Express 5 no lo trae).
- Variable de entorno nueva `JWT_SECRET` (y, si hace falta, las de la cuenta de demostración).

## 9. Fuera de alcance

- Recuperar la contraseña por email y verificar el email (no hay envío de correos).
- Inicio de sesión con terceros (OAuth: Google, Discord, Steam…) y autenticación de dos factores.
- Eliminar la cuenta, cambiar el email o el nombre, y el avatar.
- Lista de sesiones abiertas o dispositivos en el Perfil (solo "cerrar todas").
- "Recordarme" como opción: la duración de la sesión es fija.
- Caducidad absoluta de la sesión (decidido: no la hay).
- Bloqueo permanente de cuentas, CAPTCHA y comprobación de contraseñas filtradas (p. ej. Have I Been Pwned).
- Roles, administración y funciones sociales (cuentas públicas, seguir a otros).
- Migrar los datos del usuario por defecto a una cuenta.
- Selector de idioma en las pantallas de login y registro.
- Despliegue de producción, HTTPS y CORS entre dominios (si la web y la API acaban en dominios distintos, se revisan la cookie y CORS entonces).
- Proveedor externo de juegos (012) y subida de capturas (013).

## 10. Decisiones

| Tema | Decisión | Motivo |
|---|---|---|
| Dónde viven los tokens | Access token JWT en memoria + refresh token opaco en cookie `httpOnly`/`Secure`/`SameSite=Strict`, rotado y guardado con hash (RF-5, RF-7) | Respuesta del usuario: un XSS no puede robar el refresh token y la sesión se puede cerrar de verdad |
| Datos de la cuenta | Email + contraseña, con nombre visible (RF-1, RF-2) | Respuesta del usuario |
| Usuario por defecto y semilla | Desaparece el usuario por defecto; la semilla crea una cuenta de demostración; los datos actuales no se migran (RF-14, RF-25) | Respuesta del usuario |
| Alcance extra | Límite de intentos, cambiar contraseña y cerrar todas las sesiones (RF-4, RF-9, RF-15) | Respuesta del usuario |
| Requisitos de la contraseña | 12 a 128 caracteres, con al menos una mayúscula, una minúscula y un símbolo (RF-3) | Respuesta del usuario. Se le avisó de que NIST SP 800-63B y OWASP desaconsejan las reglas de composición (llevan a contraseñas previsibles) y decidió mantenerlas |
| Qué cuenta como mayúscula, minúscula y símbolo | Categorías Unicode `Lu`/`Ll`; símbolo = ni letra, ni dígito, ni espacio (RF-3) | Decidido por el agente: no discrimina letras no inglesas y es comprobable |
| Duración del access token | 15 minutos (RF-5) | Respuesta del usuario (inicialmente pidió 24 h): como vive en memoria, la renovación es invisible, y un token robado sirve poco tiempo |
| Duración de la sesión | Refresh token de 7 días que se renueva con cada uso; sin caducidad absoluta (RF-5) | Respuesta del usuario: no hay que volver a escribir la contraseña mientras se use la app |
| Enumeración en el registro | Se acepta `email_taken` (RF-1) | Respuesta del usuario: sin verificación por correo no se puede evitar; lo mitiga el límite de intentos |
| Revocación | La API comprueba la sesión en cada petición autenticada (RF-10) | Respuesta del usuario, por recomendación del agente: cerrar sesión o cambiar la contraseña surte efecto al momento, por una consulta por índice |
| Email en `User` | `User` gana `email`, visible en el Perfil (RF-23) | Respuesta del usuario |
| Algoritmo de hash | Argon2id (RF-3) | Respuesta del usuario: es el preferido por OWASP. Añade una dependencia nativa, que se justifica en el plan |

Preguntas abiertas: ninguna.

**Cambios en los documentos base** (aplicados al aprobar la spec, 2026-11-28, salvo CLAUDE.md):
- **ADR-004** (nuevo): autenticación con JWT de acceso + refresh token rotado en cookie; resuelve `architecture.md` §6 #9.
- **`data-model.md`:** `User` gana `email` y, internos de la API, `passwordHash`; nueva entidad `Session` (usuario, hash del refresh token, caducidad, fecha de creación); las reglas de unicidad son por usuario.
- **`architecture.md`:** §3 (autenticación y rutas públicas), §4 punto 3 de la Fase 3 y §6 #9 decidido.
- **CLAUDE.md** (al verificar): sin usuario por defecto, `JWT_SECRET`, cuenta de demostración y helpers de tests con sesión.

## 11. Cambios tras la revisión del usuario (2026-12-01)

Tras probar la implementación, el usuario pidió estos cambios de interfaz. Sustituyen lo que digan RF-20 y RF-23 en lo que se contradigan; el resto de la spec no cambia.

**RF-27 Requisitos de la contraseña, en dos tiempos.** En el registro y en el cambio de contraseña, mientras el campo de la contraseña nueva está vacío se muestra **una sola línea** de resumen ("Mínimo 12 caracteres, con mayúscula, minúscula y un símbolo"); en cuanto se escribe algo, la lista con cada regla y su marca de cumplida o pendiente (como hasta ahora: con texto, no solo con color, y sin anunciarse en cada pulsación). El campo sigue descrito por lo que se vea en cada momento. Motivo: no mostrar la lista entera antes de tiempo, sin dejar de dar las instrucciones antes de escribir (WCAG 3.3.2).

**RF-28 Formularios más compactos.** Las pistas bajo un campo (p. ej. "Así te saludará tu diario.") no añaden tanta separación entre campos. Es un ajuste de estilo que verifica el usuario.

**RF-29 Menú de la cuenta en el header.** El saludo del header ("Hola, Alex") pasa a ser un botón con una flecha que abre un menú con "Mi perfil" y "Cerrar sesión". Se comporta **igual que el menú "⋯" de las tarjetas de la Colección** (`GameMenu`, menú ARIA): Enter, Espacio o la flecha abajo lo abren con el foco en la primera opción, las flechas recorren las opciones, Escape lo cierra y devuelve el foco al botón, y Tab, un clic fuera o elegir una opción lo cierran. Está en escritorio y en móvil. "Cerrar sesión" desaparece del Perfil.

**RF-30 Perfil en tarjetas separadas.** La parte de la cuenta del Perfil se divide en dos tarjetas: **"Cuenta"** (el email y "Cerrar todas las sesiones", con su confirmación) y **"Contraseña"**, con un botón "Cambiar contraseña" (`aria-expanded`) que despliega el formulario; el formulario tiene "Cancelar", que lo pliega y vacía los campos. Al cambiarla con éxito, el formulario se pliega, el mensaje de éxito se anuncia y el foco vuelve al botón.

Criterios de aceptación añadidos:

26. Con el campo de la contraseña nueva vacío se ve la línea de resumen y no la lista; al escribir aparece la lista con sus marcas, y el campo queda descrito por lo que se ve (tests).
27. El botón del saludo abre y cierra el menú con ratón y teclado (flechas incluidas), Escape lo cierra devolviendo el foco, y "Cerrar sesión" lleva a `/login`; "Mi perfil" lleva al Perfil (tests).
28. El Perfil no tiene "Cerrar sesión"; "Cuenta" y "Contraseña" son tarjetas separadas; el formulario de contraseña está plegado hasta pulsar "Cambiar contraseña", "Cancelar" lo pliega y vacía, y tras cambiarla se pliega con el mensaje de éxito (tests).
29. El registro, el menú y las tarjetas se ven bien a 360 px y en escritorio, y las pistas no separan de más los campos (revisión visual del usuario).

**Fuera de alcance (decidido en la revisión):** la lógica de la Colección (¿hay catálogo común?, ¿cómo llega un juego a "mi colección"?) se define en la spec de la **012** (proveedor externo de juegos). La propuesta del agente queda anotada en `data-model.md`, "Pendiente de confirmar".
