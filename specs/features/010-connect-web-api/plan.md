# 010 — Connect Web to API · Plan

- **Estado:** Implementado

## 1. Enfoque

Construir de abajo arriba, con la web en verde después de cada paso:

1. **Tests independientes de `services/index.ts`.** Antes de cambiar nada, los tests de la web pasan a recibir el mock desde la configuración de tests (`vi.mock` en `test/setup.ts`). Así, cuando `index.ts` exporte los servicios HTTP, ningún test hace peticiones de red (RF-7, CA 10).
2. **Errores.** `ServiceErrorCode` gana `internal` y `network`, y `ErrorState` muestra el mensaje según el error (RF-4, RF-5).
3. **Servicios HTTP.** Cliente `fetch` y `createHttpServices`, probados con un `fetch` simulado (RF-1 a RF-3, RF-6).
4. **Retirar el sandbox de la app.** Sale de `Services`, del Diario, del Perfil y de los textos; el mock conserva solo el reinicio para los tests (RF-8).
5. **Conectar.** `services/index.ts` exporta los servicios HTTP y Vite redirige `/api` a la API (RF-7, RF-10).
6. **Quitar CORS de la API** (RF-12).
7. **Test de contrato web ↔ API.** Los servicios HTTP de la web contra la API real en memoria, desde `apps/api` (RF-15).
8. **Documentación y checklist manual** contra el MongoDB local con la semilla (RF-9, RF-11, RF-13).

La interfaz de servicios (`services/types.ts`) y el mock siguen siendo la referencia de comportamiento; la API ya la cumple (009).

## 2. Estructura

```
apps/web/
  vite.config.ts                    # + server.proxy y preview.proxy: /api → http://localhost:3000
  src/
    services/
      index.ts                      # exporta createHttpServices({ baseUrl: '/api/v1' })
      types.ts                      # Services sin sandbox; SandboxService sale de aquí
      errors.ts                     # + 'internal' | 'network'
      http/
        client.ts                   # request(): fetch + traducción de errores
        index.ts                    # createHttpServices({ baseUrl, fetch })
        http.test.ts                # cada método → endpoint; errores
      mock/
        index.ts                    # createMockServices → MockServices (Services + reset)
    components/ui/
      ErrorState.tsx                # + prop opcional `error`
      ErrorState.test.tsx           # nuevo
    test/
      services.ts                   # nuevo: el mock que usan los tests y resetTestServices()
      setup.ts                      # vi.mock('@/services') + reinicio tras cada test
      fastServices.ts               # sin sandbox
    hooks/useSampleData.ts(+test)   # se eliminan
    features/
      journal/JournalPage.tsx       # sin aviso de almacenamiento
      profile/ProfilePage.tsx       # sin sección "Datos de ejemplo"
      collection/gameRemovalTexts.ts# sin la pista de "Restaurar datos de ejemplo"
      */…Page.tsx                   # <ErrorState error={…} />
    lib/
      removal.ts                    # sin isSampleGame
      i18n/es.ts, en.ts             # + errores de servidor; − sampleData.*, − collection.remove.sampleHint
apps/api/
  package.json                      # − cors, − @types/cors
  .env.example                      # − CORS_ORIGIN
  src/app.ts, server.ts             # createApp() sin opciones
  src/config/env.ts(+test)          # − CORS_ORIGIN
  src/app.test.ts, test/api.ts, scripts/sampleData.test.ts
  src/test/webServices.ts           # nuevo: arranca la API en un puerto libre y crea los servicios HTTP de la web
  src/contract/webServices.contract.test.ts   # nuevo: test de contrato (RF-15)
README.md
```

## 3. Cambios por área

### 3.1 Tests de la web (paso 1)

Hoy `services/index.ts` crea el mock con 250 ms de retardo y `localStorage`, y los tests espían ese objeto (`vi.spyOn(services.x, …)`, `useFastServices`). Para que sigan igual cuando `index.ts` exporte los servicios HTTP:

- **`test/services.ts`** crea `testServices = createMockServices({ delayMs: 250 })`, exactamente lo que hoy usan los tests (mismo retardo y mismo `localStorage` de happy-dom, que `setup.ts` ya vacía), y exporta `resetTestServices()`, que llama al reinicio del mock.
- **`test/setup.ts`** sustituye el módulo:
  ```ts
  vi.mock('@/services', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/services')>()),
    services: (await import('./services')).testServices,
  }));
  ```
  `importOriginal` conserva `ServiceError` e `isServiceError` reales (la misma clase que usa el mock, por lo que `instanceof` sigue funcionando).
- **Reinicio automático.** `setup.ts` llama a `resetTestServices()` en `afterEach`. Hoy cada test que escribe por `services` tiene que restaurar a mano (CLAUDE.md); con el reinicio automático ningún test hereda datos del anterior. Las llamadas manuales a `services.sandbox.resetSampleData()` pasan a `resetTestServices()` o desaparecen.
- **`useFastServices`** recorre solo los servicios de `Services` (sin el reinicio del mock).

Este paso no cambia ningún comportamiento: con `index.ts` todavía en el mock, toda la suite tiene que seguir pasando igual.

### 3.2 Errores (`services/errors.ts`, paso 2)

- `ServiceErrorCode = ApiErrorCode | 'network'`, tomando `ApiErrorCode` de `contracts` (ya incluye `internal`). Una sola lista de códigos para la API y la web.
- **`ErrorState`** recibe `error?: unknown` y elige el texto:
  - `isServiceError(error, 'internal')` → `common.serverError`
  - `isServiceError(error, 'network')` → `common.networkError`
  - otro o ninguno → `common.error` (el actual)

  Mantiene `role="alert"` y su aspecto. Los seis usos (`DashboardPage`, `JournalPage`, `CollectionPage`, `GameDetailPage` y los dos de `ProfilePage`) pasan `error={x.error}`; `useAsync` ya expone `error` en el estado `error`. Es la excepción a "las vistas no cambian" que admite la spec (RF-5).

### 3.3 Servicios HTTP (`services/http/`, paso 3)

**`client.ts`** — `createClient({ baseUrl, fetch })` devuelve `request<T>(method, path, body?)`:

- Envía JSON (`Content-Type: application/json` solo si hay cuerpo) y `Accept: application/json`.
- **Correcto (2xx):** 204 → `undefined`; si no, `response.json()` como `T`. No se valida la respuesta en tiempo de ejecución: la API ya responde con los tipos de `contracts` (probado en la 009), y validar exigiría los esquemas de Zod en el bundle (CLAUDE.md).
- **Error:** se intenta leer el cuerpo como `ApiErrorBody`.
  - Si tiene la forma `{ error: { code, message } }` y `code` está en `API_ERROR_CODES` → `ServiceError(code, message)`.
  - Si no tiene esa forma: con estado ≥ 500 → `network` (ver Decisiones: es el proxy de Vite diciendo que la API no responde); con otro estado → `internal`.
- **`fetch` lanza** (sin conexión, petición abortada) → `ServiceError('network', …)`.
- Los ids van con `encodeURIComponent`.

**`index.ts`** — `createHttpServices({ baseUrl = '/api/v1', fetch = globalThis.fetch.bind(globalThis) } = {}): Services`, con la correspondencia de RF-2. Detalles:

- `getGame`: un `ServiceError('not_found')` → `undefined`; cualquier otro error se propaga.
- `createGame(title)` → `POST /games { title }` (200 o 201, ambos correctos).
- `updateEntry(id, input)` → `PUT /entries/:id` con `input` tal cual.
- `addBookmark(entryId, look)` → `POST /bookmarks { entryId, style, color }`; `updateBookmark` → `PATCH /bookmarks/:entryId { style, color }`.
- Sin retardo y sin `structuredClone`: cada respuesta ya es un objeto nuevo (RF-6).

`fetch` se inyecta para los tests, sin tocar el `fetch` global.

**Solo rutas relativas.** `services/http/`, `services/errors.ts` y `services/types.ts` importan solo entre sí (rutas relativas) y de `@game-journal/contracts`, sin el alias `@/` ni nada del navegador más allá de `fetch`/`Response`, que Node 22 también tiene. Así el test de contrato (§3.7) los puede importar desde `apps/api`, que no conoce el alias. Hoy `errors.ts` y `types.ts` ya cumplen esto.

### 3.4 Retirar el sandbox (paso 4)

- **`services/types.ts`:** `Services` deja de tener `sandbox`; `SandboxService` desaparece.
- **Mock:** `createMockServices` devuelve `MockServices = Services & { resetSampleData(): Promise<void> }`. `getStatus` se elimina (ya no lo consume nadie); `store.persistent()` se elimina si queda sin uso, con sus tests. La persistencia del mock en `localStorage` se conserva (sus tests la cubren y es la base de `useFastServices`).
- **`hooks/useSampleData.ts`** y su test se eliminan.
- **`JournalPage`:** sin el aviso `sampleData.notPersistent` ni `refresh()` tras guardar.
- **`ProfilePage`:** sin la sección "Datos de ejemplo", su `ConfirmDialog` y su estado (`asking`, `resetting`, `result`).
- **`gameRemovalTexts`:** sin la pista `collection.remove.sampleHint` ("también puedes recuperarlo con «Restaurar datos de ejemplo»"), que remite a un botón que ya no existe; `isSampleGame` (en `lib/removal.ts`) queda sin uso y se elimina con su test.
- **Textos:** se eliminan `sampleData.*` y `collection.remove.sampleHint` de `es.ts` y `en.ts`.
- **Tests:** los de `JournalPage`, `ProfilePage` y `services.write.test.ts` sobre el sandbox se eliminan o pasan a comprobar que el aviso y la sección ya no existen (CA 7). Los de reinicio del mock se conservan contra `resetSampleData` de `MockServices`.

### 3.5 Conectar (paso 5)

- **`services/index.ts`:** `export const services = createHttpServices();` y deja de importar `./mock`, de modo que el mock y sus datos salen del bundle de producción. El comentario de `ADR-001` ("Swap for HTTP services…") se actualiza.
- **`vite.config.ts`:**
  ```ts
  const apiProxy = { '/api': 'http://localhost:3000' };
  server: { proxy: apiProxy }, preview: { proxy: apiProxy },
  ```
  No hace falta reescribir la ruta: la API ya cuelga de `/api/v1`.

### 3.6 API sin CORS (paso 6)

- `createApp()` sin opciones; se quita `app.use(cors(...))` y `AppOptions`.
- `config/env.ts` sin `CORS_ORIGIN`. Zod ignora las claves que no conoce, así que un `.env` antiguo con `CORS_ORIGIN` sigue arrancando (caso límite de la spec, con test).
- `npm uninstall cors @types/cors -w @game-journal/api` desde la raíz.
- Tests: `app.test.ts` (se quitan los de CORS, si los hay), `test/api.ts`, `config/env.test.ts`, `scripts/sampleData.test.ts`; `.env.example` sin la variable.
- `helmet` se mantiene.

### 3.7 Test de contrato web ↔ API (paso 7, RF-15)

- **`src/test/webServices.ts`** (API): `startWebServices()` arranca `createApp().listen(0)` en `127.0.0.1` y devuelve `createHttpServices({ baseUrl: 'http://127.0.0.1:<puerto>/api/v1' })` (con el `fetch` nativo de Node) y una función para cerrar el servidor. Importa `createHttpServices` de `../../../web/src/services/http`, con un comentario que lo marca como la segunda excepción a "la API no importa la web", solo en tests.
- **`src/contract/webServices.contract.test.ts`**: usa `withTestDatabase()` (base propia, vaciada antes de cada test) y prepara los datos con `test/factories.ts`. Un test por flujo de RF-15, siempre **a través de los servicios de la web** (nunca con `supertest`):
  1. `getCurrentUser`, `listGames` y `listEntries` devuelven lo insertado, con la forma de `contracts`.
  2. `createEntry` → la entrada; repetirla → `ServiceError('duplicate_entry')`.
  3. `updateEntry` vaciando la reseña → la entrada ya no tiene `review`.
  4. `deleteGame` de un juego con entrada → desaparecen los dos; `restoreGame` → vuelven con los mismos ids.
  5. `deleteEntry` → `restoreEntry` con el mismo `id` y `loggedAt`.
  6. `createGame` con un título que ya existe (otras mayúsculas y acentos) → el existente.
  7. `addBookmark` / `updateBookmark` / `removeBookmark`; el noveno → `ServiceError('bookmark_limit')`.
  8. `getGame` con un `ObjectId` inexistente y con un id mal formado → `undefined`.
  9. `updatePreferences({ locale: 'en' })` → guardado; `locale: 'fr'` → `ServiceError('invalid')`.
- Los errores se comprueban con `isServiceError(error, código)` de la web, la misma función que usan las vistas.
- Corre con `npm test -w @game-journal/api` (y, por tanto, con `npm test` desde la raíz), sobre el mismo `MongoMemoryReplSet` que el resto de tests de la API.

### 3.8 Textos (i18n)

| Clave | es | en |
|---|---|---|
| `common.serverError` | Error de servidor. Inténtalo de nuevo más tarde. | Server error. Please try again later. |
| `common.networkError` | No se puede conectar con el servidor. Inténtalo de nuevo más tarde. | Can't connect to the server. Please try again later. |

Se eliminan `sampleData.*` y `collection.remove.sampleHint`.

### 3.9 Documentación (paso 8)

README: sección "Arrancar el entorno completo": Docker Desktop y el contenedor `game-journal-mongo`, `apps/api/.env` a partir de `.env.example`, `npm run seed -w @game-journal/api`, `npm run dev:api` en una terminal y `npm run dev` en otra; sin `CORS_ORIGIN`. La tabla de comandos aclara que la web necesita la API.

## 4. Decisiones técnicas

| Decisión | Justificación | Alternativa descartada |
|---|---|---|
| Los tests reciben el mock con `vi.mock('@/services')` en `setup.ts` | `index.ts` queda limpio (solo HTTP) y el mock sale del bundle; los tests que espían `services` no cambian | Elegir en `index.ts` con `import.meta.env.MODE === 'test'`: mete la condición de tests en el código de la app y arrastra el mock al bundle |
| Mock de los tests con el mismo retardo (250 ms) y `localStorage` que hoy | Ningún test cambia de comportamiento; los que necesitan rapidez ya usan `useFastServices` | Mock sin retardo: rompería los tests que esperan ver "Cargando…" |
| Reinicio del mock en `afterEach` | Ningún test depende de lo que escribió el anterior; quita una regla que había que recordar | Mantener el reinicio manual |
| `ServiceErrorCode = ApiErrorCode \| 'network'` | Una sola lista de códigos con la API | Repetir los códigos en la web |
| Cuerpo de error no reconocible con estado ≥ 500 → `network` | Con la API parada, el proxy de Vite responde 500 sin cuerpo JSON; la API siempre responde su 500 con `{ error: { code: 'internal' } }`. Así se cumple CA 8 ("No se puede conectar con el servidor") | Tratarlo como `internal`: con la API parada diría "Error de servidor" |
| Respuestas sin validar en tiempo de ejecución | La API ya garantiza la forma (009); Zod no entra en el bundle | Validar con los esquemas de `contracts` |
| `fetch` inyectable en `createHttpServices` | Tests sin red y sin tocar globales | `vi.stubGlobal('fetch')` o una librería como `msw` |
| `ErrorState` con prop opcional `error` | Un solo componente decide el texto; sin prop sigue igual | Un componente por tipo de error, o resolver el texto en cada vista |
| Proxy fijo a `http://localhost:3000`, en `server` y `preview` | Es el `PORT` por defecto de la API; `preview` también la necesita para probar el build | Variable de entorno para el destino |
| Quitar la pista "Restaurar datos de ejemplo" al eliminar un juego y `isSampleGame` | Remite a un botón que la spec retira (RF-8) | Dejar un texto que apunta a algo inexistente |
| Test de contrato en `apps/api`, con la API escuchando en un puerto libre y el `fetch` de Node | La API ya tiene la base en memoria y `withTestDatabase`; un puerto real ejercita el mismo `fetch` que la web, cabeceras y 204 incluidos | Ponerlo en la web: tendría que arrancar MongoDB en memoria en happy-dom y depender de la API. Usar `supertest`: no pasa por `createHttpServices` |
| Datos de partida con `test/factories.ts` | Cada test prepara exactamente lo que necesita y es rápido | Usar la semilla: más lenta y acopla el test a los datos de ejemplo |

## 5. Dependencias

- **Nuevas:** ninguna. `fetch` es nativo en el navegador y en happy-dom.
- **Eliminadas:** `cors` y `@types/cors` de `apps/api`.

## 6. Impacto en documentos base

- **Spec (precisión, sin cambio de fondo):** RF-4 dice que un cuerpo que no es el formato de error es `internal`; se precisa que, con estado ≥ 500, es `network` (la petición no llegó a la API). Redacción de RF-4 ajustada al aprobar el plan (2026-11-28).
- Al verificar (ya listado en la spec): `architecture.md` §4 (flujo con la API) y §5 (sin `cors`), ADR-001 "Cerrada", `prd.md` §7 y `CLAUDE.md` (la web usa la API; el mock solo en tests, con `vi.mock` en `setup.ts` y reinicio automático; sin `CORS_ORIGIN`; sin `SandboxService` ni `useSampleData`; el test de contrato y la segunda excepción de importación, con la regla de rutas relativas en `services/http/`).
- `data-model.md`: sin cambios. ADR nuevo: no hace falta (las decisiones ya están en ADR-001/002 y `architecture.md`).

## 7. Verificación

| CA | Cómo |
|---|---|
| 1, 2 | Checklist manual con MongoDB en Docker, semilla, `npm run dev:api` y `npm run dev`: ver los datos en las cuatro vistas; crear, editar, eliminar y deshacer entradas y juegos; marcapáginas; idioma; recargar y borrar `localStorage` |
| 3 | `http.test.ts`: cada método llama con el método, la URL y el cuerpo de RF-2 (fetch simulado) |
| 4 | `http.test.ts`: cada código de negocio → `ServiceError` con ese código; 500 con cuerpo de la API → `internal`; 500 sin cuerpo y `fetch` que lanza → `network`; 4xx sin cuerpo → `internal` |
| 5 | `http.test.ts`: `getGame` con 404 → `undefined`; 204 → se resuelve |
| 6 | `ErrorState.test.tsx`: los tres textos en español e inglés; un test de vista (p. ej. Dashboard) con `listGames` rechazando `network` |
| 7 | Tests de `JournalPage` y `ProfilePage`: no aparecen el aviso ni la sección; `grep` sin `sandbox`, `useSampleData` ni `sampleData.` en `src` (salvo el reinicio del mock) |
| 8 | Checklist manual con la API parada; `LocaleGate` ya tiene test de fallo al leer el usuario |
| 9 | Revisión de imports (`grep` de `services/http` y `services/mock` fuera de `services/` y `test/`) |
| 10 | El `vi.mock` de `setup.ts`; un test que comprueba que `services` en tests es el mock |
| 11 | Tests de la API en verde; `grep` sin `cors`/`CORS_ORIGIN` en `apps/api`; test de `loadEnv` con un `CORS_ORIGIN` sobrante |
| 12 | `npm run build`, `typecheck`, `lint`, `test`, `npx prettier --check .` desde la raíz |
| 13 | Revisión del README |
| 14 | `webServices.contract.test.ts`: un test por flujo de RF-15, en verde con `npm test` desde la raíz |

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| `vi.mock` en `setupFiles` no se aplica a algún import (alias `@/services` frente a rutas relativas) | Todo el código importa `@/services`; el test del CA 10 lo comprueba; se hace en el paso 1, con `index.ts` aún en el mock, para aislar el problema |
| El reinicio automático rompe un test que dependía del estado del anterior | Se ejecuta la suite completa en el paso 1; un test así se corrige para que prepare sus datos |
| El proxy de Vite responde distinto a lo esperado con la API parada | Se comprueba en la checklist manual (CA 8); la regla "≥ 500 sin cuerpo de la API → `network`" cubre también 502/503/504 |
| Diferencias pequeñas entre mock y API que solo aparecen con datos reales (orden, campos vacíos) | Checklist manual completa de las features 002–008 sobre la API; cualquier diferencia se trata como bug de la 010 o de la 009 |
| Ids de la semilla distintos en cada ejecución: enlaces guardados dejan de funcionar | Esperado (caso límite de la spec): la ficha muestra "no encontrado" |
| Quitar CORS impide llamar a la API desde otro origen en el futuro | Decidido en la spec; se vuelve a añadir en el despliegue si hace falta |
| Alguien usa `@/` o algo del navegador en `services/http/` y el test de contrato deja de compilar en la API | El propio test de contrato lo detecta (falla `typecheck`/`test` de la API); la regla queda en un comentario en `services/http/index.ts` y en `CLAUDE.md` |
| El test de contrato encuentra diferencias reales entre la web y la API | Es su objetivo: se corrige en la 010 (lado web) o como fallo de la 009 (lado API), anotándolo |
