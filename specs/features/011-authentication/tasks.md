# 011 — Authentication · Tasks

- **Estado:** Aprobadas

Leyenda: `[ ]` pendiente · `[x]` completada **y verificada**. No empezar sin aprobación de spec y plan.

## Bloque A — Contratos (RF-1, RF-3, RF-17, plan §3.1)

- [x] A1. `contracts/src/auth.ts`: `EMAIL_MAX`, `normalizeEmail`, `isValidEmail`, `DISPLAY_NAME_MAX`. _Verif.: `auth.test.ts`: recorte y minúsculas, emails válidos e inválidos (sin `@`, con espacios, más de 254)._
- [x] A2. `auth.ts`: `PASSWORD_MIN`/`PASSWORD_MAX`, `PasswordRule`, `normalizePassword` (NFC) y `passwordProblems` (puntos de código; `\p{Lu}`, `\p{Ll}`, símbolo `[^\p{L}\p{N}\s]`). _Verif.: `auth.test.ts`: cada regla por separado, 11/12 y 128/129 caracteres contados en puntos de código (emojis), `É`/`ñ` como mayúscula/minúscula, `€` y emoji como símbolo, espacio no es símbolo, NFC (CA 2)._
- [x] A3. `schemas/auth.ts`: `registerInputSchema` (issues con `message` = `PasswordRule`), `loginInputSchema` (sin reglas de composición, máximo 1024), `changePasswordInputSchema`, `authResponseSchema`; exportar todo desde `index.ts` y los tipos inferidos (`RegisterInput`, `LoginInput`, `ChangePasswordInput`, `AuthResponse`). _Verif.: `schemas/auth.test.ts` (normaliza el email, una contraseña sin símbolo da un issue `symbol` en `password`, quita campos desconocidos) y tests de tipos._
- [x] A4. `userSchema` gana `email`; actualizar el test de tipos de `User` y `MOCK_USER` de la web (`email: 'alex@example.com'`). _Verif.: `npm run typecheck`; `schemas/user.test.ts`._ Nota: para que la API compile hasta B2, `UserDoc.email` es opcional de momento y `toUser` devuelve `''` si falta (el usuario por defecto no tiene email); en B2 el email pasa a obligatorio y el usuario por defecto, hasta C5, se crea con `default@example.com` y una contraseña aleatoria; el test de contrato lo espera así hasta el bloque H.
- [x] A5. `API_ERROR_CODES` + `unauthorized`, `invalid_credentials`, `email_taken`, `rate_limited`; `ERROR_STATUS` de la API con 401/401/409/429. _Verif.: typecheck en todos los workspaces; test de `ApiError` con los estados nuevos._

## Bloque B — Núcleo de autenticación en la API (RF-1 a RF-10, plan §3.2)

- [x] B1. Instalar `argon2`, `jose` y `express-rate-limit` en `@game-journal/api` desde la raíz y comprobar que `argon2` carga en Windows. _Verif.: `npm ls argon2 jose express-rate-limit -w @game-journal/api`; un test de `passwords` que hace un hash pasa (si el binario falla, aplicar el plan B `@node-rs/argon2` y anotarlo aquí)._ Resultado: `argon2` 0.45.2 carga su binario precompilado en Windows; no hizo falta el plan B.
- [x] B2. `User.model.ts`: `email` (único, índice parcial `users_email_unique`) y `passwordHash` (`select: false`); `toUser` con `email`. Actualizar `test/factories.ts` (`insertUser` con email y hash). _Verif.: test del modelo: dos usuarios con el mismo email → `E11000`; un usuario sin email no choca; `toUser` no incluye `passwordHash`._
- [x] B3. `Session.model.ts` con sus índices (hash único, `previousTokenHash`, `userId`, TTL en `expiresAt`). _Verif.: test que lista los índices de la colección._
- [x] B4. `services/passwords.ts`: `hashPassword`, `verifyPassword`, `dummyVerify` (Argon2id m=19456, t=2, p=1). _Verif.: `passwords.test.ts`: el hash empieza por `$argon2id$v=19$m=19456,t=2,p=1$`, dos hashes de la misma contraseña son distintos, verificar la buena y la mala (CA 3)._
- [x] B5. `services/tokens.ts`: `createTokens(secret)` con `signAccessToken`/`verifyAccessToken` (HS256, 15 min, `iss`, `aud`, `sub`, `sid`). _Verif.: `tokens.test.ts`: token válido; otra firma, `alg: none`, HS512, caducado (`vi.setSystemTime`), otro `iss`/`aud`, sin `sid` → `unauthorized` (CA 6)._
- [x] B6. `auth.service.ts`: `register`, `login` (con `dummyVerify` si no existe el email) y `startSession` (refresh token de 32 bytes, SHA-256 en la base, 7 días). _Verif.: `auth.service.test.ts`: registro guarda email normalizado y hash, `email_taken` con el mismo email en mayúsculas, login correcto, email inexistente y contraseña incorrecta → `invalid_credentials`, la sesión guarda un hex de 64 y no el token (CA 2, CA 3, CA 4)._
- [x] B7. `refresh` con rotación atómica, margen de 30 s y detección de reutilización. _Verif.: `auth.service.test.ts`: rota y el anterior deja de rotar; el anterior dentro de 30 s devuelve solo access token; pasados 30 s cierra la sesión; token desconocido o sesión caducada → `unauthorized` (CA 7)._
- [x] B8. `logout`, `logoutAll`, `changePassword` (verifica la actual, cierra todas y abre una nueva) y `authenticate` (JWT + sesión viva). _Verif.: `auth.service.test.ts`: tras cada uno, los access tokens afectados fallan en `authenticate`; `changePassword` con la actual mala → `invalid_credentials`; la nueva sirve para el login y la vieja no (CA 8, CA 9)._

## Bloque C — HTTP de la API (RF-11 a RF-17, plan §3.3)

- [x] C1. `config/env.ts`: `JWT_SECRET` obligatoria (≥ 32 caracteres); `createApp({ jwtSecret, rateLimits })`; `server.ts` pasa `env.JWT_SECRET` y deja de llamar a `ensureDefaultUser`. _Verif.: `env.test.ts`: sin `JWT_SECRET` y con uno de 31 caracteres falla, y el mensaje no contiene el valor (CA 13)._
- [x] C2. `controllers/cookies.ts` (`setRefreshCookie`, `clearRefreshCookie`, `readRefreshCookie`) y `middlewares/sameOrigin.ts`. _Verif.: tests: lee `gj_refresh` entre otras cookies y con la cabecera ausente; `sameOrigin` rechaza `Sec-Fetch-Site: cross-site`/`same-site` y la falta de `Content-Type: application/json`, y deja pasar `same-origin`, `none` y sin cabecera._
- [x] C3. `middlewares/authenticate.ts` (Bearer → `req.userId`, `req.sessionId`; `types/express.d.ts`); montarlo en `routes/index.ts` delante de `users`, `games`, `entries` y `bookmarks`; quitar `router.use(currentUser)` y borrar `currentUser.ts`. _Verif.: `authenticate.test.ts` (sin cabecera, otro esquema, token inválido → 401 sin detalles); typecheck._
- [x] C4. Helpers de tests: `signedInUser(overrides?)` (hash precalculado, `startSession`) y `as(user)` en `test/api.ts`; quitar `defaultUser`; `INTERNAL_FIELDS` + `passwordHash`, `refreshTokenHash`, `previousTokenHash`; `test/db.ts` sin `forgetDefaultUser`. Migrar los tests de rutas y servicios que usaban el usuario por defecto. _Verif.: `npm test -w @game-journal/api` en verde (excepto el test de contrato, que se adapta en H) y `grep defaultUser apps/api/src` sin resultados salvo el contrato._ Nota: además de `signedInUser` y `as(user)`, cada archivo de rutas llama a `withTestPlayer()`, que crea un jugador con sesión antes de cada test; `api()` envía su token y `testPlayer()` sustituye a `defaultUser()`, así los tests existentes casi no cambian. `anonymous()` hace peticiones sin sesión. El test de contrato compila pero falla hasta H (9 tests), como estaba previsto.
- [x] C5. Quitar `ensureDefaultUser`, `defaultUserId`, `forgetDefaultUser` y `DEFAULT_DISPLAY_NAME` de `users.service.ts` y sus tests. _Verif.: typecheck; `grep` sin resultados (RF-14)._ Nota: como la semilla usaba `ensureDefaultUser`, su código nuevo (D2: cuenta de demostración y `removeAccountlessUsers`) se escribió aquí; sus tests quedan para D2.
- [x] C6. `middlewares/rateLimits.ts`: los cinco límites del plan con el `handler` que responde `rate_limited` y `Retry-After`; los tests normales usan límites altos por `createApp({ rateLimits })`. _Verif.: `rateLimits.test.ts` con los valores reales: 5 fallos de login para el mismo email → el 6.º da 429 con `Retry-After`; otro email desde la misma IP aún entra; pasada la ventana (`vi.setSystemTime` o ventana corta) vuelve a dejar; un login correcto no cuenta como fallo (CA 12)._
- [x] C7. `auth.controller.ts` y `auth.routes.ts`: `register`, `login`, `refresh`, `logout`, `logout-all`, `password`, con `Cache-Control: no-store` y la cookie. _Verif.: `auth.routes.test.ts`: registro 201 con `{ accessToken, user }` y listas vacías después; `Set-Cookie` con `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age=604800`; `no-store`; mismo cuerpo para email inexistente y contraseña mala; `refresh` rota la cookie; `logout` borra la cookie y es idempotente; `expectNoInternalFields` (CA 1–5, 7–9)._
- [x] C8. `routes/protection.test.ts`: todas las rutas protegidas sin token → 401, y `health`, `register`, `login`, `refresh` y `logout` no lo exigen. _Verif.: el propio test (CA 10)._
- [x] C9. `routes/isolation.test.ts` con dos usuarios: listar, leer, editar, eliminar y restaurar juegos y entradas, y poner/cambiar/quitar marcapáginas del otro → `not_found`; el mismo título de juego en los dos usuarios. _Verif.: el propio test (CA 11)._
- [x] C10. `errorHandler`: test con `console.error` espiado y una petición con `Authorization` y cookie que provoca un error interno; el log no contiene el token ni la cookie. _Verif.: el propio test + revisión de que la API no registra peticiones (CA 24)._

## Bloque D — Configuración, semilla y documentación (RF-6, RF-25, plan §3.4)

- [ ] D1. `.env.example`: `JWT_SECRET` vacío con la orden para generarlo y la cuenta de demostración; añadir `JWT_SECRET` al `apps/api/.env` local del usuario (lo hace el usuario). _Verif.: revisión; `npm run dev:api` arranca con el `.env` actualizado (manual)._ Hecho: `.env.example` con `JWT_SECRET` y la cuenta de demostración. Pendiente: que el usuario añada `JWT_SECRET` a su `.env` y compruebe que `npm run dev:api` y la semilla arrancan.
- [x] D2. Semilla: borra los usuarios sin email y sus datos, crea o actualiza `demo@example.com` / `Diario-de-juegos-2026` (nombre "Alex"), cierra sus sesiones y carga los datos de ejemplo; sigue negándose en producción. _Verif.: `sampleData.test.ts`: la cuenta existe, `login` con la contraseña de demostración funciona, tiene los datos de ejemplo, un usuario antiguo sin email y sus juegos desaparecen, ejecutarla dos veces no duplica nada (CA 22)._
- [x] D3. README: `JWT_SECRET`, cuenta de demostración y volver a sembrar tras la 011. _Verif.: revisión._

## Bloque E — Servicios de la web (RF-18, RF-19, plan §3.5)

- [x] E1. `services/types.ts`: `AuthService` y `Services.auth`. _Verif.: typecheck (falla hasta E3/E4; se completa en el bloque)._
- [x] E2. `services/http/session.ts`: token en memoria y `renew()` compartido; avisa a `onSessionExpired` solo cuando la renovación falla con `unauthorized`. _Verif.: `session.test.ts`: tres `renew()` simultáneos → un solo `refresh`; `network` no avisa; no escribe en `localStorage`, `sessionStorage` ni `document.cookie` (CA 18)._
- [x] E3. `http/client.ts` con `Authorization` y repetición única tras renovar; `http/index.ts` con `auth` (`restoreSession` → `undefined` ante `unauthorized`; `logout` olvida el token aunque falle). _Verif.: `http.test.ts`: cada método de `auth` (método, URL, cuerpo `{}` en `refresh`/`logout`); 401 → `refresh` → repite con el token nuevo; tres peticiones con 401 → un `refresh`; `refresh` fallido → `unauthorized` y aviso; las rutas de `/auth` no se reintentan (CA 16)._
- [x] E4. Mock: `auth` con la sesión iniciada por defecto, `MOCK_PASSWORD`, `email_taken`, `expireSession()` en `MockServices` y `resetSampleData` que vuelve a iniciarla. _Verif.: `services.auth.test.ts` (mock); `npm test -w @game-journal/web` entero en verde sin tocar tests de vistas._ Nota: el mock tiene un solo jugador y sus datos; registrar una cuenta solo cambia quién es (id, email y nombre), y `getCurrentUser` sigue respondiendo el jugador de ejemplo.
- [x] E5. Comprobar que `services/http/`, `errors.ts` y `types.ts` siguen sin importar `@/`. _Verif.: `grep "@/"` sin resultados._

## Bloque F — Sesión, rutas y pantallas de la web (RF-20 a RF-22, RF-24, plan §3.6)

- [x] F1. `lib/safeRedirect.ts`. _Verif.: `safeRedirect.test.ts`: `/collection?q=x` se conserva; `//evil.example`, `https://evil.example`, `/\evil`, `javascript:alert(1)`, `/login`, `/register`, vacío → `/` (CA 14)._
- [x] F2. `app/SessionProvider.tsx` y `hooks/useSession.ts` (`restoring | signedIn | signedOut` con `reason`), suscrito a `onSessionExpired`. _Verif.: `SessionProvider.test.tsx`: restaura la sesión; sin sesión → `signedOut`; `network` al restaurar → `signedOut`; `expireSession()` → `signedOut` con `expired`; `logout` → `signedOut`._
- [x] F3. `LocaleGate` desde la sesión (con `key` por usuario) y `App.tsx` con `SessionProvider`. _Verif.: `LocaleGate.test.tsx` y `language.test.tsx`: "Cargando…" mientras restaura; sin sesión, idioma del navegador; con sesión, el del usuario; al cerrar sesión, otra vez el del navegador (CA 21)._
- [x] F4. `RequireSession` (navega en un efecto sin desmontar; `<Navigate replace>` en la carga inicial) y `PublicOnly`; `routes.tsx` con las dos ramas. _Verif.: `routes.test.tsx`: sin sesión `/collection?q=x` → `/login?next=…`; con sesión `/login` → `/`; tras `expireSession()` con un borrador en el libro aparece la confirmación de salida y, al quedarse, el borrador sigue (CA 14, CA 17)._ Nota (desvío): al cerrar sesión, `LocaleGate` vuelve a montar la app con el idioma del navegador y `RequireSession` lleva a `/login?next=<página actual>` (el plan decía sin `next`); al caducar la sesión, el idioma y la página se mantienen, para que el aviso de cambios sin guardar funcione.
- [ ] F5. Textos `auth.*` en `es.ts` y `en.ts` (plan §3.9). _Verif.: typecheck e `i18n.test.ts`; el usuario revisa los textos (CA 21)._ Hecho: textos `auth.*` en los dos idiomas, typecheck e `i18n.test.ts` en verde. Pendiente: revisión de los textos por el usuario. Además, en G se corrigieron dos tests inestables de `LocaleGate.test.tsx` (comprobaban `<html lang>` antes de que su efecto llegara): ahora esperan con `waitFor`.
- [x] F6. `components/ui/TextField.tsx`. _Verif.: `TextField.test.tsx`: `label` asociada, pista y error en `aria-describedby`, `aria-invalid` con error._
- [x] F7. `components/PasswordRequirements.tsx` sobre `passwordProblems`. _Verif.: test: marca cada regla como cumplida o pendiente con texto para lectores de pantalla (no solo color), sin `aria-live`._
- [x] F8. `lib/authForms.ts`: `validateLogin`, `validateRegister`, `validatePasswordChange` y el reparto de `details` de un `invalid` por campos. _Verif.: `authForms.test.ts`._ Nota: la lógica común de los tres formularios va en `hooks/useAuthForm` (valores, comprobación, errores del servicio y foco), y `ServiceError` gana `details` (el cliente HTTP los copia de la respuesta) para repartir un `invalid` por campos.
- [x] F9. `features/auth/AuthLayout.tsx` y `LoginPage.tsx`. _Verif.: `LoginPage.test.tsx`: un `h1`, título del documento; campos vacíos → errores y foco al primero; `invalid_credentials`, `rate_limited` y `network` en el `alert` sin borrar el email; botón "Entrando…" deshabilitado; éxito → vuelve a `next`; aviso de sesión caducada; `autocomplete` correcto (CA 14, CA 17, CA 20)._
- [x] F10. `RegisterPage.tsx`. _Verif.: `RegisterPage.test.tsx`: requisitos visibles y actualizados al escribir; `email_taken`; `invalid` con `details` repartido por campos; éxito → `/` (CA 1, CA 20)._

## Bloque G — Perfil (RF-23, plan §3.7)

- [x] G1. Textos `profile.account.*` en `es.ts` y `en.ts`. _Verif.: typecheck e `i18n.test.ts`._ Los textos los revisa el usuario junto con los de F5.
- [x] G2. `AccountSection`: email, "Cerrar sesión" y "Cerrar todas las sesiones" con `ConfirmDialog` (`destructive`, `busy`); montarla en `ProfilePage`. _Verif.: `ProfilePage.account.test.tsx`: muestra el email; cerrar sesión → `/login` sin datos del usuario; cerrar todas pide confirmación, cancelar no hace nada, confirmar → `/login`; un fallo de `logoutAll` se anuncia (CA 19)._
- [x] G3. `ChangePasswordForm` con `PasswordRequirements` y confirmación. _Verif.: `ProfilePage.account.test.tsx`: contraseñas distintas → error; actual incorrecta → `invalid_credentials`; éxito → mensaje en `role="status"` y campos vacíos (CA 19, CA 20)._

## Bloque H — Test de contrato (RF-26, plan §3.8)

- [ ] H1. `test/webServices.ts`: `fetch` con tarro de cookies (`gj_refresh`, `Max-Age=0`, `Path`) y `signUp()`; `startWebServices` con el `jwtSecret` de los tests. _Verif.: los flujos existentes del contrato pasan tras `signUp()`._
- [ ] H2. Flujos nuevos: registro y `users/me` con email, `email_taken`, login e `invalid_credentials`, `restoreSession` con y sin cookie, renovación tras un access token caducado, `logout` → `restoreSession` es `undefined`, `changePassword` y login con la nueva, y aislamiento entre dos usuarios. _Verif.: `npm test -w @game-journal/api -- src/contract` en verde (CA 23)._

## Bloque I — Documentación y verificación

- [ ] I1. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y `npx prettier --check .` pasan desde la raíz; el build de la web no incluye Zod (tamaño comparable al de la 010, 445 kB). _Verif.: comandos (CA 25)._
- [ ] I2. **Manual (usuario)**, con Docker, `JWT_SECRET` en `.env`, `npm run seed -w @game-journal/api`, `npm run dev:api` y `npm run dev`:
  1. Sin sesión, la app lleva a `/login`; entrar con la cuenta de demostración → Dashboard con los datos de ejemplo (CA 22).
  2. Recargar → la sesión sigue (CA 15). En las herramientas del navegador, `gj_refresh` es `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/v1/auth`, y no hay tokens en `localStorage`/`sessionStorage` (CA 18).
  3. Registrar una cuenta nueva viendo cómo se marcan los requisitos → Colección vacía; volver a la demo y ver que no se mezclan los datos (CA 1).
  4. Abrir `/collection?q=zelda` sin sesión → login → vuelve a esa dirección (CA 14).
  5. Cambiar la contraseña; en una ventana privada con la sesión anterior, la siguiente acción lleva a `/login` (CA 8, CA 9).
  6. "Cerrar todas las sesiones" con confirmación → `/login` en el idioma del navegador (CA 19, CA 21).
  7. Cinco contraseñas incorrectas → "Demasiados intentos…" (CA 12).
  8. Con la API parada, el login muestra "No se puede conectar con el servidor…".

  _Verif.: manual (usuario)._
- [ ] I3. **Accesibilidad (usuario):** login, registro y cambio de contraseña con teclado y con un lector de pantalla; un gestor de contraseñas rellena y guarda las credenciales. _Verif.: tests de F6–F10 y G3 + manual (usuario) (CA 20)._
- [ ] I4. **Responsive (usuario):** las pantallas de login y registro y la sección "Cuenta" del Perfil se ven bien a 360 px y en escritorio, sin scroll horizontal. _Verif.: revisión visual (usuario)._
- [ ] I5. Recorrer los 25 criterios de aceptación y anotar con qué tarea o test se cumple cada uno. _Verif.: tabla en el informe de verificación._
- [ ] I6. Documentos: `architecture.md` §5 (dependencias de la 011); `prd.md` §7 (011 implementada); CLAUDE.md (sin usuario por defecto, `JWT_SECRET`, cuenta de demostración, `signedInUser`/`as`, el mock con sesión iniciada y `expireSession()`, rutas públicas y `RequireSession`, `AuthService`); estado `Implementada` / `Implementado` / `Implementadas` de spec, plan y tareas. _Verif.: revisión._
