# 010 — Connect Web to API · Spec

- **Estado:** Implementada
- **Fase:** 3 — Backend Integration

## 1. Objetivo

Hacer que la web lea y escriba sus datos en la API (`apps/api`, feature 009) en lugar de en el servicio mock, **sin tocar las vistas** más allá de lo que deja de existir: solo cambia la implementación de los servicios que exporta `apps/web/src/services/index.ts` (ADR-001). El mock queda solo para los tests. Además, retirar lo que solo tenía sentido con el mock (`SandboxService`, el aviso de almacenamiento y "Restaurar datos de ejemplo") y conectar la web y la API en desarrollo con el proxy de Vite.

## 2. Contexto

Las features 001 a 008 construyeron la web sobre la interfaz de servicios (`services/types.ts`) con un mock que guarda en `localStorage` (ADR-001, ADR-002). La 009 creó la API con las mismas operaciones, las mismas reglas y los mismos códigos de error que el mock, más `internal` (500), y con el formato `{ error: { code, message, details? } }` definido en `contracts` (`API_ERROR_CODES`, `ApiErrorBody`).

La 010 **cierra el ADR-001**: el frontend funciona con la API cambiando `services/index.ts`. También resuelve dos decisiones pendientes de `architecture.md` §6: la caché de datos del servidor (#7: se mantiene `useAsync`) y el destino de `SandboxService` y del aviso de almacenamiento (#8: desaparecen de la app).

Situación actual relevante:

- **`SandboxService`** existe solo en el mock y hace dos cosas: `getStatus()` dice si `localStorage` puede guardar (si no, el Diario muestra `sampleData.notPersistent`), y `resetSampleData()` vuelve a los datos de ejemplo (sección "Datos de ejemplo" del Perfil). Lo usan `hooks/useSampleData`, `JournalPage` y `ProfilePage`; los tests lo usan para reiniciar el objeto `services` global.
- Con la API, los datos están en MongoDB (el aviso sobra) y los datos de ejemplo se cargan con la semilla de la 009 (`npm run seed -w @game-journal/api`), que hace lo mismo que "Restaurar datos de ejemplo" y está prohibida en producción.
- `useAsync` ya cubre `loading | success | error` y `reload()`. Las vistas muestran `ErrorState` con el mensaje genérico `common.error` ("No se pudo cargar la información…") cuando falla una carga, y cada escritura tiene su propio mensaje de error.
- `LocaleGate` espera al usuario y, si no puede leerlo, usa el idioma del navegador.
- La API usa `cors` limitado a `CORS_ORIGIN`. Con el proxy de Vite el navegador ve un solo origen y CORS no hace falta.
- Las portadas y capturas de ejemplo (`/mock/covers/…`, `/mock/captures/…`) las sirve la web desde `public/`; la semilla de la API guarda esas mismas rutas.

## 3. User stories

- Como jugador, quiero que mis entradas, juegos, marcapáginas y mi idioma se guarden en la base de datos, para no perderlos al borrar los datos del navegador o cambiar de navegador.
- Como jugador, quiero que la app se comporte igual que hasta ahora (crear, editar, eliminar y deshacer, marcapáginas, idioma), aunque los datos vengan de la API.
- Como jugador, quiero saber si el problema es del servidor ("Error de servidor") o de la conexión, en lugar de ver una pantalla rota.
- Como jugador, no quiero ver avisos ni botones que solo tenían sentido con los datos de prueba del navegador.
- Como desarrollador, quiero arrancar la web y la API con dos comandos sencillos y que se hablen sin configurar CORS.
- Como desarrollador, quiero que los tests de la web sigan sin red, con el mock.
- Como desarrollador, quiero un test automático que demuestre que los servicios HTTP de la web funcionan contra la API real, para detectar diferencias entre las dos sin depender de probarlo a mano.

## 4. Requisitos funcionales

### Servicios HTTP

**RF-1 Implementación HTTP.** Nueva implementación de `Services` en `apps/web/src/services/http/` (p. ej. `createHttpServices({ baseUrl })`) que cumple la misma interfaz que el mock (`GameService`, `JournalService`, `BookmarkService`, `UserService`) usando `fetch` contra los endpoints de la API (009, RF-12 a RF-16). Las peticiones van a la ruta relativa `/api/v1`.

**RF-2 Correspondencia de operaciones.** Cada método llama a su endpoint:

| Método | Endpoint |
|---|---|
| `users.getCurrentUser` / `updatePreferences` | `GET /users/me` · `PATCH /users/me/preferences` |
| `games.listGames` / `getGame` / `createGame` / `deleteGame` / `restoreGame` | `GET /games` · `GET /games/:id` · `POST /games` · `DELETE /games/:id` · `POST /games/:id/restore` |
| `journal.listEntries` / `createEntry` / `updateEntry` / `deleteEntry` / `restoreEntry` | `GET /entries` · `POST /entries` · `PUT /entries/:id` · `DELETE /entries/:id` · `POST /entries/:id/restore` |
| `bookmarks.listBookmarks` / `addBookmark` / `updateBookmark` / `removeBookmark` | `GET /bookmarks` · `POST /bookmarks` · `PATCH /bookmarks/:entryId` · `DELETE /bookmarks/:entryId` |

`getGame` devuelve `undefined` cuando la API responde 404 `not_found`, como el mock con un id desconocido. Las respuestas 204 se resuelven sin leer cuerpo.

**RF-3 Errores de negocio.** Una respuesta de error de la API con un código de negocio (`invalid`, `not_found`, `duplicate_entry`, `duplicate_game`, `duplicate_bookmark`, `bookmark_limit`) se convierte en un `ServiceError` con **el mismo código**, así las vistas siguen reconociéndolos sin parsear mensajes.

**RF-4 Errores del servidor y de conexión.** `ServiceErrorCode` gana dos códigos:
- `internal`: la API responde 500 con su cuerpo de error, o un estado de error por debajo de 500 sin el formato de error.
- `network`: la petición no llega a la API: `fetch` falla (sin conexión) o llega una respuesta de estado ≥ 500 sin el formato de error de la API (el proxy de Vite con la API parada). Precisado en el plan.

**RF-5 Mensajes de error.** Cuando falla una **carga** (`ErrorState`), el mensaje depende del error:
- `internal` → "Error de servidor. Inténtalo de nuevo más tarde."
- `network` → "No se puede conectar con el servidor. Inténtalo de nuevo más tarde."
- cualquier otro → el mensaje genérico actual (`common.error`).

Las **escrituras** siguen mostrando su mensaje actual (p. ej. "No se pudo guardar. Inténtalo de nuevo."). No hay aviso global nuevo. Los textos nuevos van en `es.ts` y `en.ts` (textos exactos en el plan).

**RF-6 Sin retardo simulado.** Los servicios HTTP no añaden el retardo de 250 ms del mock.

### Elección de la implementación

**RF-7 La app usa la API.** `services/index.ts` exporta siempre los servicios HTTP. No hay variable para elegir el mock en la app. El mock (`services/mock`) se conserva **solo para los tests**: la configuración de tests sustituye los servicios por el mock, y ningún test de la web hace peticiones de red.

### `SandboxService` y avisos del mock

**RF-8 Fuera de la app.** `SandboxService` sale de la interfaz `Services` y de la app:
- el Diario deja de mostrar el aviso `sampleData.notPersistent`;
- el Perfil deja de tener la sección "Datos de ejemplo" y su confirmación;
- `hooks/useSampleData` y los textos `sampleData.*` se eliminan.

El mock conserva lo que necesiten los tests para reiniciar sus datos (p. ej. `resetSampleData` como utilidad de tests); cómo exactamente se decide en el plan.

**RF-9 Datos de ejemplo con la API.** Mientras se desarrolla, los datos de ejemplo se cargan con la semilla de la 009 (`npm run seed -w @game-journal/api`). No se añade ningún endpoint para restaurarlos. En la versión final simplemente no se siembra (la semilla ya se niega en producción).

### Entorno de desarrollo

**RF-10 Proxy de Vite.** En desarrollo (`vite` y `vite preview`), Vite redirige `/api` a `http://localhost:3000`. El navegador ve un solo origen.

**RF-11 Arranque.** `npm run dev` arranca la web y `npm run dev:api` la API, cada una en su terminal (sin dependencia nueva para arrancarlas juntas).

**RF-12 Quitar CORS de la API.** Como la web llega a la API por el proxy, la API deja de usar `cors`: se quitan el middleware, la dependencia, la variable `CORS_ORIGIN` (de `config/env.ts`, `.env.example` y los tests) y la opción `corsOrigin` de `createApp`. Sin CORS, el navegador bloquea las llamadas desde otros orígenes, que es lo más seguro. `helmet` y el resto de la seguridad de la 009 se mantienen. Un `.env` antiguo con `CORS_ORIGIN` sigue funcionando (la variable se ignora).

**RF-13 Documentación.** El README explica cómo arrancar el entorno completo: Docker con el MongoDB local, `.env` de la API, semilla, `npm run dev:api` y `npm run dev`.

### Carga de datos

**RF-14 Se mantiene `useAsync`.** Las vistas siguen cargando con `useAsync` y los hooks actuales. El comportamiento visible no cambia: estados de carga y error, `reload()` sin pasar por "Cargando…" (el libro no se desmonta al guardar) y escritura optimista de los marcapáginas con vuelta atrás si la API la rechaza.

### Test de integración

**RF-15 Test de contrato web ↔ API.** Un test automático ejecuta los servicios HTTP de la web (`createHttpServices`) contra la API real (`createApp`) escuchando en un puerto local, sobre el MongoDB en memoria de los tests de la API (nunca Docker ni Atlas), con el `fetch` nativo de Node. Cubre los flujos clave:
- leer el usuario, los juegos y las entradas;
- crear una entrada, y `duplicate_entry` al repetirla;
- editar una entrada vaciando un campo (desaparece);
- eliminar un juego con entrada y deshacer (vuelven los dos con los mismos ids);
- eliminar una entrada y deshacer;
- crear un juego con un título que ya existe (devuelve el existente);
- poner, cambiar y quitar un marcapáginas, y `bookmark_limit` al pasar de 8;
- `getGame` con un id inexistente → `undefined`;
- cambiar el idioma, e `invalid` con un idioma desconocido.

Vive en `apps/api`, que ya tiene la base en memoria, e importa los servicios HTTP de la web por ruta relativa. Es la **segunda excepción** a "la API no importa la web" (la primera es la semilla), y solo en tests. Por eso `services/http/` y lo que importa usan solo rutas relativas y `contracts`, sin el alias `@/`.

## 5. Requisitos no funcionales

- **ADR-001:** ninguna vista, hook ni `lib/` cambia por usar la API. Las únicas excepciones son las de RF-5 (mensaje de `ErrorState` según el error) y RF-8 (quitar el aviso y la sección de datos de ejemplo).
- **Equivalencia:** el comportamiento con la API es el mismo que con el mock en todas las features 002–008.
- **Seguridad:** la web no contiene secretos ni la cadena de conexión; solo conoce la ruta `/api/v1`. La API no acepta peticiones desde otros orígenes del navegador (RF-12).
- **Accesibilidad:** los mensajes nuevos se anuncian como los actuales de `ErrorState`.
- **Dependencias:** ninguna nueva. `fetch` nativo; se elimina `cors` de la API.
- **Bundle:** la web no importa los esquemas de Zod de `contracts` (CLAUDE.md).
- **Calidad:** `build`, `typecheck`, `lint`, `test` y `prettier --check` en verde desde la raíz.

## 6. Criterios de aceptación

1. Con el MongoDB local en marcha, la semilla cargada, `npm run dev:api` y `npm run dev`, la web muestra en el Dashboard, el Diario, la Colección y el Perfil los datos de la base (checklist manual).
2. Crear, editar, eliminar y deshacer entradas y juegos, poner, cambiar y quitar marcapáginas y cambiar el idioma quedan guardados en la base: tras recargar la página, y tras borrar el `localStorage` del navegador, se siguen viendo (checklist manual).
3. Cada método de los servicios HTTP llama a su endpoint con el método, la ruta y el cuerpo de RF-2, comprobado con tests con `fetch` simulado.
4. Una respuesta de error con código de negocio produce un `ServiceError` con ese código; un 500 o un cuerpo inesperado producen `internal`, y un fallo de `fetch` produce `network`. Comprobado con tests.
5. `getGame` con un id inexistente devuelve `undefined`; eliminar (204) se resuelve sin error.
6. Una carga que falla con `internal` muestra "Error de servidor…", con `network` "No se puede conectar con el servidor…", y con otro error el mensaje genérico; en los dos idiomas. Comprobado con tests.
7. El Diario no muestra el aviso de almacenamiento y el Perfil no tiene la sección "Datos de ejemplo". `SandboxService`, `useSampleData` y los textos `sampleData.*` ya no existen en la app.
8. Con la API parada, las vistas muestran "No se puede conectar con el servidor…" y la app no se queda en blanco; `LocaleGate` usa el idioma del navegador (checklist manual).
9. `services/index.ts` exporta los servicios HTTP; ninguna vista importa desde `services/http` ni `services/mock`.
10. Los tests de la web no hacen peticiones de red reales.
11. La API no usa `cors` ni lee `CORS_ORIGIN`; sus tests pasan.
12. `npm run build`, `npm run typecheck`, `npm run lint`, `npm test` y `npx prettier --check .` pasan desde la raíz.
13. El README explica cómo arrancar el entorno completo.
14. El test de contrato de RF-15 cubre todos los flujos de su lista y pasa con `npm test` desde la raíz.

## 7. Casos límite

- La API no está arrancada o MongoDB está parado → `network` o `internal` → mensaje correspondiente en cada vista, sin bucles de reintento.
- La API arranca después que la web → al recargar la página, todo funciona.
- Base vacía (sin semilla) → la API crea el usuario por defecto; la web muestra sus estados vacíos.
- Dos pestañas abiertas: una elimina un juego y la otra intenta crear su entrada → `not_found`, que la vista ya trata.
- Escritura que falla (red caída al guardar una entrada) → el formulario conserva el borrador y muestra su error de guardado, como hoy.
- Marcapáginas optimista rechazado (`bookmark_limit`, red) → vuelve a como estaba y avisa, como hoy.
- Deshacer pasados 10 s: la interfaz ya no lo ofrece, aunque la API lo admitiría durante 7 días (sin cambio).
- Cambiar de idioma con la API parada → vuelve al idioma anterior (comportamiento de la 008).
- Datos guardados en `localStorage` por el mock de las fases 1–2 → se ignoran; no se migran ni se borran.
- Ids del mock (`g-…`, `e-…`) en enlaces o en el historial → la API responde `not_found` → la ficha muestra "no encontrado".
- Portadas y capturas de la semilla (`/mock/covers/…`) → las sigue sirviendo la web desde `public/`.
- Un `.env` de la API con `CORS_ORIGIN` → se ignora y la API arranca.

## 8. Dependencias

- Feature 009 implementada (API, semilla, MongoDB local en Docker).
- Docker Desktop abierto y `apps/api/.env` configurado para la checklist manual.
- Ninguna dependencia nueva. Se elimina `cors` (y sus tipos) de la API.

## 9. Fuera de alcance

- Arrancar la web y la API con un solo comando (decidido: dos comandos).
- Elegir el mock en la app (variable `VITE_DATA_SOURCE` o similar).
- Restaurar los datos de ejemplo desde la web o un endpoint de la API.
- TanStack Query u otra caché de datos del servidor.
- Un aviso global de errores.
- Autenticación, registro y varios usuarios reales (011).
- Proveedor externo de juegos y cambios en `Game` (012).
- Subir capturas (013).
- Migrar a la API los datos guardados en `localStorage` por el mock (ADR-002).
- Cambios en la API más allá de quitar CORS.
- Paginación, actualizaciones en tiempo real entre pestañas, modo sin conexión y reintentos automáticos.
- Build y despliegue de producción (servir la web y la API juntas). Si en el despliegue la web y la API quedan en dominios distintos, CORS se vuelve a añadir entonces.
- Tests de extremo a extremo con navegador (Playwright o similar).
- Traducir los datos de los juegos.

## 10. Decisiones

| Tema | Decisión | Motivo |
|---|---|---|
| Mock o API | La app usa siempre la API; el mock queda solo para los tests (RF-7) | Respuesta del usuario: el desarrollo ya incluye la API |
| `SandboxService` | Sale de la app: sin aviso de almacenamiento ni "Restaurar datos de ejemplo" (RF-8) | Respuesta del usuario: con la API los datos están en MongoDB y no hay sandbox que restaurar |
| Datos de ejemplo | Solo con la semilla de la 009; en la versión final no se siembra (RF-9) | Respuesta del usuario: que la app no esté vacía mientras se desarrolla, sin código nuevo que retirar después |
| Caché de datos | Se mantiene `useAsync` (RF-14) | Respuesta del usuario; resuelve `architecture.md` §6 #7 |
| Arranque | Dos comandos: `npm run dev` (web) y `npm run dev:api` (API) (RF-11) | Respuesta del usuario: sin dependencia nueva |
| Errores del servidor | Códigos `internal` y `network`; mensajes "Error de servidor" y "No se puede conectar con el servidor" en `ErrorState`; las escrituras mantienen sus mensajes (RF-4, RF-5) | Respuesta del usuario |
| Tests | Servicios HTTP probados con `fetch` simulado y, además, un test de contrato contra la API real en memoria (RF-15) | Respuesta del usuario. El test de contrato se añadió al reabrir la spec (2026-11-28): comprueba de forma automática que la web y la API encajan |
| CORS | Se quita de la API (RF-12) | Respuesta del usuario: con el proxy no hace falta, y sin él el navegador bloquea otros orígenes |
| Destino del proxy | Fijo a `http://localhost:3000` | Decidido por el agente: es el `PORT` por defecto de la API; simplicidad |

Preguntas abiertas: ninguna.

**Cambios en los documentos base:**
- Aplicados al aprobar la spec (2026-11-28):
  - **ADR-001:** sección "Actualización (spec 010)": el mock queda solo para los tests; el ADR se cierra al implementar la 010.
  - **ADR-002:** sección "Actualización (spec 010)": sustituido por la API para la app.
  - **`architecture.md`:** §3 punto 9 (proxy y CORS), §4 punto 2 de la Fase 3 (contenido de la 010) y §6 #7 y #8 decididos.
- Al verificar la implementación (describen el estado del código):
  - **`architecture.md`:** §4 flujo de datos con la API y §5 sin `cors`.
  - **ADR-001:** estado "Cerrada".
  - **`prd.md` §7:** estado de la Fase 3.
  - **CLAUDE.md:** la web usa la API, el mock solo en tests, comandos de arranque y sin `CORS_ORIGIN`.
