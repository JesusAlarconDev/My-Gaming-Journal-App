# 010 — Connect Web to API · Tasks

- **Estado:** Implementadas

Leyenda: `[ ]` pendiente · `[x]` completada **y verificada**. No empezar sin aprobación de spec y plan.

## Bloque A — Los tests reciben el mock (RF-7, plan §3.1)

Con `services/index.ts` todavía en el mock: nada cambia de comportamiento.

- [x] A1. Medir el build actual de la web (`npm run build`, JS de `dist/assets`) y anotarlo como referencia para E3. _Verif.: tamaño anotado en este archivo._ Referencia: `index-*.js` 445,51 kB (gzip 138,26 kB).
- [x] A2. `createMockServices` devuelve `MockServices = Services & { resetSampleData(): Promise<void> }` (el reinicio pasa a estar fuera de `sandbox`; `sandbox` sigue existiendo hasta el bloque D). _Verif.: `npm run typecheck`; tests de reinicio del mock en `services.write.test.ts` adaptados y en verde._
- [x] A3. `test/services.ts`: `testServices = createMockServices({ delayMs: 250 })` y `resetTestServices()`. _Verif.: typecheck._
- [x] A4. `test/setup.ts`: `vi.mock('@/services', …)` con `importOriginal` que sustituye solo `services` por `testServices`, y `resetTestServices()` en `afterEach`. Actualizar su comentario. _Verif.: test nuevo que comprueba que `services` en los tests es `testServices`; `ServiceError` sigue siendo la clase real (`isServiceError` reconoce los errores del mock)._
- [x] A5. Sustituir las llamadas manuales a `services.sandbox.resetSampleData()` y `fast.sandbox.resetSampleData()` por `resetTestServices()` / `fast.resetSampleData()` o quitarlas si el reinicio automático ya las cubre; `useFastServices` recorre solo los servicios de `Services`. _Verif.: `npm test -w @game-journal/web` entero en verde, sin cambiar ningún test de vista._

## Bloque B — Errores del servidor y de conexión (RF-4, RF-5)

- [x] B1. `services/errors.ts`: `ServiceErrorCode = ApiErrorCode | 'network'` (con `ApiErrorCode` de `contracts`). _Verif.: typecheck; test de `errors.test.ts` con `internal` y `network`._
- [x] B2. Textos `common.serverError` y `common.networkError` en `es.ts` y `en.ts` (textos del plan §3.7). _Verif.: typecheck y `i18n.test.ts`._
- [x] B3. `ErrorState` con prop opcional `error`: `internal` → `common.serverError`, `network` → `common.networkError`, otro o ninguno → `common.error`; mantiene `role="alert"`. _Verif.: `ErrorState.test.tsx`: los tres casos en español y en inglés._
- [x] B4. Pasar `error={…}` en los seis usos (`DashboardPage`, `JournalPage`, `CollectionPage`, `GameDetailPage` y los dos de `ProfilePage`). _Verif.: test del Dashboard con `listGames` rechazando `ServiceError('network')` → "No se puede conectar con el servidor…"; resto de tests en verde (CA 6)._

## Bloque C — Servicios HTTP (RF-1 a RF-3, RF-6)

- [x] C1. `services/http/client.ts`: `createClient({ baseUrl, fetch })` → `request<T>(method, path, body?)`: JSON de ida y vuelta, 204 → `undefined`, cuerpo `ApiErrorBody` con código conocido → `ServiceError(code)`, sin ese formato con estado ≥ 500 → `network` y por debajo → `internal`, `fetch` que lanza → `network`. _Verif.: tests con `fetch` simulado de cada rama (CA 4)._
- [x] C2. `services/http/index.ts`: `createHttpServices({ baseUrl = '/api/v1', fetch })` con `users` y `games` (RF-2); `getGame` con `not_found` → `undefined`; ids con `encodeURIComponent`. _Verif.: `http.test.ts`: método, URL y cuerpo de cada método; `getGame` 404 → `undefined`; `deleteGame` 204 se resuelve (CA 3, CA 5)._
- [x] C3. `journal` y `bookmarks` en `createHttpServices`. _Verif.: `http.test.ts`: método, URL y cuerpo de cada método; `duplicate_entry` y `bookmark_limit` llegan como `ServiceError` con su código (CA 3, CA 4)._
- [x] C4. Comprobar que `services/http/`, `services/errors.ts` y `services/types.ts` solo usan rutas relativas y `@game-journal/contracts` (sin `@/`), y dejar la regla en un comentario de `services/http/index.ts`. _Verif.: `grep "@/" apps/web/src/services/http apps/web/src/services/errors.ts apps/web/src/services/types.ts` sin resultados._

## Bloque D — Retirar el sandbox de la app (RF-8)

- [x] D1. `JournalPage` sin el aviso `sampleData.notPersistent` ni `refresh()` tras guardar; adaptar sus tests (los del aviso pasan a comprobar que no aparece aunque el almacenamiento falle). _Verif.: tests de `JournalPage` y `JournalPage.bookmarks` en verde (CA 7)._
- [x] D2. `ProfilePage` sin la sección "Datos de ejemplo", su `ConfirmDialog` ni su estado; adaptar sus tests. _Verif.: test: el Perfil no tiene el botón "Restaurar datos de ejemplo"; resto de tests del Perfil en verde (CA 7)._
- [x] D3. `gameRemovalTexts` sin la pista `collection.remove.sampleHint`; eliminar `isSampleGame` de `lib/removal.ts` y su test. _Verif.: tests de la Colección y la ficha (confirmación de eliminar) en verde._
- [x] D4. Eliminar `hooks/useSampleData.ts` y su test; quitar `sandbox` y `SandboxService` de `services/types.ts` y del mock (y `getStatus`; `store.persistent()` y sus tests si quedan sin uso); quitar las exportaciones de `services/index.ts`. _Verif.: typecheck; tests del mock en verde._ Nota: `store.persistent()` se conserva porque los tests del almacén del mock lo usan para comprobar que sigue en memoria cuando el almacenamiento falla.
- [x] D5. Eliminar `sampleData.*` y `collection.remove.sampleHint` de `es.ts` y `en.ts`. _Verif.: typecheck, `i18n.test.ts`; `grep` sin `sandbox`, `useSampleData`, `sampleData` ni `sampleHint` en `apps/web/src` salvo `resetSampleData` del mock (CA 7)._

## Bloque E — Conectar la web a la API (RF-7, RF-10)

- [x] E1. `services/index.ts` exporta `createHttpServices()` y deja de importar `./mock`; actualizar su comentario. _Verif.: `npm test -w @game-journal/web` en verde (siguen con el mock gracias a A4) (CA 10); `grep` de imports de `services/http` y `services/mock` fuera de `services/` y `test/` vacío (CA 9)._
- [x] E2. `vite.config.ts`: `server.proxy` y `preview.proxy` con `'/api': 'http://localhost:3000'`. _Verif.: manual en H3 (`npm run dev` + `dev:api`, `GET /api/v1/health` desde `localhost:5173`)._ Comprobado por Claude (2026-11-28): `/api/v1/health`, `/users/me` y `/games` responden por el proxy con los datos de la base; con la API parada, el proxy responde 502 sin cuerpo (→ `network`, cubierto en `http.test.ts`). Comprobado en el navegador por el usuario en H3.
- [x] E3. Build de producción sin el mock. _Verif.: `npm run build`; tamaño comparado con A1 (debe bajar); `dist/assets` sin datos del mock (p. ej. sin el título de un juego de ejemplo)._ Resultado: 430,20 kB (gzip 133,71 kB), −15,3 kB respecto a A1; sin datos del mock ni Zod.

## Bloque F — API sin CORS (RF-12)

- [x] F1. `createApp()` sin opciones ni `cors`; `server.ts`, `test/api.ts` y `app.test.ts` actualizados. _Verif.: `npm test -w @game-journal/api`._
- [x] F2. `config/env.ts` sin `CORS_ORIGIN`; actualizar `env.test.ts` y `sampleData.test.ts`. _Verif.: test: `loadEnv` con un `CORS_ORIGIN` sobrante arranca y lo ignora (CA 11)._
- [x] F3. `npm uninstall cors @types/cors -w @game-journal/api` desde la raíz; `.env.example` sin `CORS_ORIGIN`. _Verif.: `grep -ri cors apps/api` sin resultados fuera de `node_modules`; `npm run typecheck` y tests de la API en verde (CA 11)._

## Bloque G — Test de contrato web ↔ API (RF-15, plan §3.7)

- [x] G1. `apps/api/src/test/webServices.ts`: `startWebServices()` arranca `createApp().listen(0)` en `127.0.0.1` y devuelve los servicios HTTP de la web (importados de `../../../web/src/services/http`, con el comentario de la segunda excepción) y una función para cerrar el servidor. _Verif.: `npm run typecheck` (la API compila los archivos de la web que importa); un test que llama a `getCurrentUser()` y recibe el usuario por defecto._
- [x] G2. Contrato de lectura y entradas: flujos 1, 2, 3 y 5 de RF-15 (leer usuario, juegos y entradas; crear entrada y `duplicate_entry`; editar vaciando la reseña; eliminar una entrada y deshacer). _Verif.: `npm test -w @game-journal/api -- src/contract/webServices.contract.test.ts` (CA 14)._
- [x] G3. Contrato de juegos: flujos 4, 6 y 8 (eliminar un juego con entrada y deshacer con los mismos ids; crear un juego con título existente; `getGame` inexistente y mal formado → `undefined`). _Verif.: el mismo test (CA 14)._
- [x] G4. Contrato de marcapáginas e idioma: flujos 7 y 9 (poner, cambiar y quitar; `bookmark_limit` al noveno; `locale: 'en'` guardado y `'fr'` → `invalid`). _Verif.: el mismo test; los errores se comprueban con `isServiceError` de la web (CA 14)._

## Bloque H — Documentación y verificación

- [x] H1. README: arrancar el entorno completo (Docker y el contenedor `game-journal-mongo`, `.env` de la API, semilla, `npm run dev:api` y `npm run dev` en dos terminales); la tabla de comandos aclara que la web necesita la API. _Verif.: revisión (CA 13)._
- [x] H2. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y `npx prettier --check .` pasan desde la raíz. _Verif.: comandos (CA 12)._
- [x] H3. **Manual con la API (usuario):**
  1. Docker con `game-journal-mongo`, `npm run seed -w @game-journal/api`, `npm run dev:api` y `npm run dev`.
  2. Dashboard, Diario, Colección y Perfil muestran los datos de la base (CA 1).
  3. Crear y editar una entrada; eliminarla y deshacer; eliminar un juego y deshacer; crear un juego nuevo al escribir una entrada.
  4. Poner, cambiar y quitar un marcapáginas.
  5. Cambiar el idioma.
  6. Recargar la página y, después, borrar el `localStorage` del navegador y recargar: todo sigue igual (CA 2).
  7. El Diario no muestra el aviso de almacenamiento y el Perfil no tiene "Datos de ejemplo" (CA 7).

  _Verif.: manual (usuario)._
- [x] H4. **Manual con la API parada (usuario):** con `npm run dev` y sin `dev:api`, las vistas muestran "No se puede conectar con el servidor…" y la app no se queda en blanco; la app sale en el idioma del navegador. Con la API arrancada y el contenedor de MongoDB parado, las vistas muestran "Error de servidor…". _Verif.: manual (usuario) (CA 6, CA 8)._
- [x] H5. Accesibilidad y responsive: los mensajes de error siguen en `role="alert"` y con el mismo aspecto; el Diario y el Perfil sin las piezas retiradas se ven bien en móvil y escritorio. _Verif.: tests (B3) + revisión visual (usuario)._ Ajuste tras la revisión del usuario (2026-11-28): `ErrorState` ocupaba todo el ancho; ahora mide lo que su texto (`w-fit`, como mucho `max-w-xl`). Comprobado por el usuario.
- [x] H6. Recorrer los 14 criterios de aceptación de la spec y anotar con qué tarea o test se cumple cada uno. _Verif.: tabla en el informe de verificación._
- [x] H7. Documentos: `architecture.md` §4 (flujo con la API) y §5 (sin `cors`); ADR-001 "Cerrada"; `prd.md` §7 (010 implementada); `CLAUDE.md` (la web usa la API; el mock solo en tests con `vi.mock` en `setup.ts` y reinicio automático; sin `SandboxService`, `useSampleData` ni `CORS_ORIGIN`; comandos de arranque; test de contrato y la regla de rutas relativas de `services/http/`); estado `Implementada` / `Implementado` / `Implementadas` de spec, plan y tareas. _Verif.: revisión._
