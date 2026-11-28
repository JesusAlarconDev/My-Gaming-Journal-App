# 009 — Backend Foundation · Plan

- **Estado:** Implementado

## 1. Enfoque

Construir de abajo arriba, con cada paso verificable por separado:

1. **Contratos.** Mover las reglas compartidas a `contracts`, comprobando que la web sigue en verde, y después escribir los esquemas de Zod, los tipos inferidos y los errores.
2. **Esqueleto de la API.** Workspace, configuración validada, `app.ts` con salud, errores y 404, y los scripts de la raíz.
3. **Persistencia.** Conexión, modelos con índices y la infraestructura de tests con `MongoMemoryReplSet`.
4. **Recursos, uno a uno.** Usuario (con el usuario por defecto), juegos, entradas y marcapáginas, cada uno con su servicio, controlador, rutas y tests.
5. **Operaciones entre recursos.** Eliminar en cascada y restaurar, con transacciones.
6. **Semilla y `server.ts`.** Después, `.env.example` y la comprobación manual contra el MongoDB de desarrollo (local en Docker).

El mock del frontend (`apps/web/src/services/mock/index.ts`) es la referencia de comportamiento: cada regla y cada código de error se traslada a la API con un test.

## 2. Estructura a crear

```
packages/contracts/
  package.json                 # + zod, + vitest (dev), "sideEffects": false, script test
  src/
    index.ts                   # exporta también text, errors y schemas
    text.ts                    # normalizeTitle, cleanTitle, TITLE_MAX, TEXT_MAX (movidos de la web)
    text.test.ts               # movido de apps/web/src/lib/text.test.ts
    errors.ts                  # API_ERROR_CODES, ApiErrorCode, ApiErrorBody
    schemas/
      game.ts                  # gameSchema, gameTitleInputSchema
      journal-entry.ts         # journalEntrySchema, journalEntryInputSchema, journalEntryFieldsSchema
      bookmark.ts              # bookmarkSchema, bookmarkLookSchema, bookmarkInputSchema
      user.ts                  # userSchema, userPreferencesSchema
      *.test.ts
    game.ts, journal-entry.ts, bookmark.ts, user.ts   # tipos = z.infer de los esquemas; constantes
apps/api/
  package.json                 # @game-journal/api
  tsconfig.json
  vitest.config.ts
  .env.example
  src/
    config/        env.ts (+ test), database.ts
    middlewares/   currentUser.ts, validate.ts, errorHandler.ts, notFound.ts
    errors/        ApiError.ts, mongoErrors.ts
    models/        User.model.ts, Game.model.ts, JournalEntry.model.ts, Bookmark.model.ts
    services/      users.service.ts, games.service.ts, entries.service.ts, bookmarks.service.ts (+ tests)
    controllers/   users.controller.ts, games.controller.ts, entries.controller.ts, bookmarks.controller.ts
    routes/        index.ts, health.routes.ts, users.routes.ts, games.routes.ts, entries.routes.ts, bookmarks.routes.ts
    scripts/       seed.ts (CLI), sampleData.ts (+ test)
    types/         express.d.ts (req.userId)
    test/          globalSetup.ts, db.ts, factories.ts
    app.ts
    server.ts
    *.routes.test.ts / api tests junto a cada ruta
```

## 3. Cambios por área

### 3.1 Contratos (`packages/contracts`)

- **Reglas compartidas (RF-7b).**
  - `normalizeTitle` pasa de `apps/web/src/lib/text.ts` a `contracts/src/text.ts`, con su test. Se borra `lib/text.ts`.
  - `TITLE_MAX` y `TEXT_MAX` salen de `lib/entryDraft.ts`. `MINUTES_MAX` se queda, porque es solo del formulario.
  - Se añade `cleanTitle` (recortar y juntar espacios), que hoy está dentro de `createGame` del mock.
  - Los 6 sitios que los importan se actualizan: `collectionView`, `gameSearch`, `entryDraft`, `EditSecondPage`, `GameSearchCombobox` y `mock/index.ts`. No hay reexportaciones.
- **Esquemas (RF-7).** Están en `src/schemas/`, y cada archivo de tipos pasa a `export type X = z.infer<typeof xSchema>`. Las constantes (`GAME_STATUSES`, `BOOKMARK_LIMIT`…) siguen donde están. Para que los tipos **no cambien de forma**:
  - `Rating` usa `z.literal([1, 2, 3, 4, 5])`, que sigue siendo `1 | 2 | 3 | 4 | 5` y no `number`.
  - `CategoryRatings` usa `z.partialRecord(z.enum(RATING_CATEGORIES), ratingSchema)`, que rechaza categorías desconocidas.
  - Las fechas usan `z.iso.datetime()` (texto ISO con `Z`).
  - Un test de tipos (`expectTypeOf`) compara cada tipo inferido con la forma actual.
- **Esquemas de entrada:**
  - `journalEntryFieldsSchema`: los campos editables, sin `gameId`. Incluye:
    - `review`, `likedText` y `dislikedText` hasta `TEXT_MAX`;
    - `completedAt ≥ startedAt`;
    - fechas no posteriores a mañana en UTC (`notAfterTomorrow`, que recibe la hora actual para poder probarla).
  - `journalEntryInputSchema`: lo anterior más `gameId`.
  - `gameTitleInputSchema`: `{ title }` con `cleanTitle`, de 1 a `TITLE_MAX` caracteres.
  - `bookmarkLookSchema` y `bookmarkInputSchema` (`entryId` + aspecto).
  - `userPreferencesSchema`: `locale` opcional, que tiene que ser `es` o `en`.
- **Validación sin cambios en la web.** La web sigue validando con `validateEntryInput` y `validateDraft`, porque cambiar su validación es de la 010 o posterior.
- **Errores (RF-8):**
  - `API_ERROR_CODES`: los 6 del mock más `internal`.
  - `ApiErrorBody = { error: { code, message, details?: { field, message }[] } }`.
- **`"sideEffects": false`** en el `package.json` de `contracts`. Los esquemas viven en módulos aparte, así el bundle de la web, que solo usa tipos, `normalizeTitle` y constantes, no incluye Zod. Se comprueba comparando el tamaño del build antes y después.

### 3.2 API: configuración y app

- **`config/env.ts`:** `loadEnv(source = process.env)` valida con Zod:
  - `NODE_ENV`: `development`, `test` o `production`. Por defecto, `development`.
  - `PORT`: número, 3000 por defecto.
  - `MONGODB_URI`: obligatorio, tiene que empezar por `mongodb://` o `mongodb+srv://`.
  - `CORS_ORIGIN`: una URL, `http://localhost:5173` por defecto.

  Si falla, lanza un error que lista **los nombres** de las variables, nunca sus valores.
- **`app.ts`:** `createApp({ corsOrigin })` monta en este orden:
  1. `helmet()`
  2. `cors({ origin })`
  3. `express.json({ limit: '100kb' })`
  4. `/api/v1` con las rutas
  5. `notFound`
  6. `errorHandler`

  No conecta ni escucha.
- **`errors/ApiError.ts`:** `ApiError(code, message, details?)` y la tabla de código a estado HTTP del ADR-003 §5.
- **`middlewares/errorHandler.ts`** traduce cada error:

  | Error que llega | Respuesta |
  |---|---|
  | `ApiError` | el estado de su código |
  | JSON mal formado (`entity.parse.failed`) | 400 `invalid` |
  | Cuerpo demasiado grande (`entity.too.large`) | 413 `invalid` |
  | `CastError` de Mongoose | 404 `not_found` |
  | Cualquier otro | 500 `internal`, sin traza; `console.error` en el servidor salvo en tests |
- **`middlewares/validate.ts`:**
  - `validateBody(schema)` usa `safeParse`, cambia `req.body` por el resultado (sin campos desconocidos, RF-11) y, si falla, lanza `invalid` con `details`, cada uno con `field` (la ruta unida con puntos) y `message`. En Express 5, una petición sin cuerpo deja `req.body` como `undefined`, y el esquema la rechaza.
  - `validateObjectId(param)` responde `not_found` si el id no es un `ObjectId` válido (RF-10).
- **`middlewares/currentUser.ts`:** pone en `req.userId` el id del usuario por defecto, que obtiene de `usersService.defaultUserId()` (guardado en memoria tras la primera consulta). El tipo de `req.userId` se declara en `types/express.d.ts`.

### 3.3 API: persistencia

- **`config/database.ts`:** `connectDatabase(uri)` conecta y ejecuta `syncIndexes()` en los cuatro modelos. Así los índices TTL y los parciales existen siempre (CA-15). Hay una función `disconnectDatabase()` para cerrar.
- **Modelos** (fechas como `Date`; ids como `ObjectId` con `ref`):

  | Modelo | Campos | Índices |
  |---|---|---|
  | `User` | `displayName`, `avatarUrl?`, `preferences.locale?`, `createdAt` | — |
  | `Game` | `userId`, `title`, `normalizedTitle`, `coverUrl?`, `platforms`, `genres`, `releaseYear?`, `developer?`, `description?`, `deletedAt` (`Date \| null`, `null` por defecto) | único parcial (`userId`, `normalizedTitle`); `{ userId, normalizedTitle }` para ordenar; TTL `deletedAt` 604800 s |
  | `JournalEntry` | campos de `JournalEntry` + `deletedAt` + `deletedWithGame` (booleano) | único parcial (`userId`, `gameId`); (`userId`, `loggedAt`); TTL `deletedAt` 604800 s |
  | `Bookmark` | `userId`, `entryId`, `style`, `color`, `createdAt` | único (`userId`, `entryId`) |

  - **Filtro de los índices parciales:** `{ deletedAt: { $type: 'null' } }`. Por eso `deletedAt` vale `null` mientras el documento está activo. El TTL ignora los valores que no son fechas, así que no borra lo activo.
- **Conversión a contratos:** cada modelo exporta un `toX(doc)` explícito (`toGame`, `toEntry`, `toUser`, `toBookmark`) que devuelve el tipo de `contracts`:
  - `id` como texto, fechas con `toISOString()`;
  - sin `_id`, `__v`, `userId` del juego, `normalizedTitle`, `deletedAt` ni `deletedWithGame`;
  - sin propiedades `undefined`.

  Los servicios devuelven siempre tipos de `contracts`, y los controladores solo los envían.
- **Errores de clave duplicada:** `errors/mongoErrors.ts` exporta `isDuplicateKeyError(err)` (código 11000). Cada servicio lo captura al insertar o restaurar y lanza el `duplicate_*` que corresponde. Esto cubre las peticiones simultáneas (RF-18, CA-9).

### 3.4 API: servicios y endpoints

Los servicios reciben `userId` como primer argumento y nunca ven `req` ni `res`. Todas las consultas filtran por `userId` y `deletedAt: null` (RF-25, RF-19).

- **`users.service`:**
  - `ensureDefaultUser()` busca el primer usuario por `createdAt` y, si no hay ninguno, crea `{ displayName: 'Alex', preferences: {} }` (el nombre del usuario del mock).
  - `defaultUserId()`, `getUser()`, `updatePreferences()`. Esta última actualiza solo las claves recibidas con `$set` sobre `preferences.<clave>`, así que combina en vez de sustituir.
- **`games.service`:**
  - `list`: orden por `normalizedTitle` y, en caso de empate, por `_id`.
  - `get`.
  - `create`: devuelve `{ game, created }`, y el controlador responde 201 o 200 según `created`.
  - `remove`: en una transacción, pone `deletedAt` al juego y a su entrada activa (con `deletedWithGame: true`) y borra del todo el marcapáginas de esa entrada.
  - `restore`: en una transacción, comprueba que no haya conflicto de título (`duplicate_game`), quita `deletedAt` al juego y a la entrada con `deletedWithGame` y devuelve el juego.
- **`entries.service`:**
  - `list`: orden por `loggedAt` descendente.
  - `create`: el juego tiene que estar activo y no puede haber otra entrada activa; si no, `not_found` o `duplicate_entry`.
  - `update`: aplica `writtenFields`, portado del mock. Lo vacío se quita con `$unset`, y el `id`, el juego, `loggedAt`, `images` y `suggestedGames` se conservan.
  - `remove`: en una transacción, la entrada recibe `deletedAt` y su marcapáginas se borra.
  - `restore`: la entrada tiene que estar eliminada (si no, `not_found`), su juego activo (si no, `not_found`) y no puede haber otra entrada activa (si no, `duplicate_entry`). Quita `deletedAt` y `deletedWithGame`.
- **`bookmarks.service`:**
  - `list`, `add`, `update` y `remove`, con el orden de comprobaciones del mock: aspecto, entrada activa, duplicado y límite (`BOOKMARK_LIMIT` de `contracts`).
- **Transacciones:** `mongoose.connection.transaction(async (session) => …)`, que reintenta solo los errores transitorios.
- **Rutas** (`routes/index.ts` monta todo en `/api/v1`):

  | Método y ruta | Middlewares | Controlador → servicio |
  |---|---|---|
  | `GET /health` | — | `{ status: 'ok' }` |
  | `GET /users/me` · `PATCH /users/me/preferences` | `currentUser` · + `validateBody(userPreferencesSchema)` | `users` |
  | `GET /games` · `POST /games` | `currentUser` · + `validateBody(gameTitleInputSchema)` | `games` |
  | `GET` · `DELETE /games/:id` · `POST /games/:id/restore` | `currentUser`, `validateObjectId('id')` | `games` |
  | `GET /entries` · `POST /entries` | `currentUser` · + `validateBody(journalEntryInputSchema)` | `entries` |
  | `PUT` · `DELETE /entries/:id` · `POST /entries/:id/restore` | `currentUser`, `validateObjectId('id')` (+ `validateBody(journalEntryFieldsSchema)` en `PUT`) | `entries` |
  | `GET /bookmarks` · `POST /bookmarks` | `currentUser` · + `validateBody(bookmarkInputSchema)` | `bookmarks` |
  | `PATCH` · `DELETE /bookmarks/:entryId` | `currentUser`, `validateObjectId('entryId')` (+ `validateBody(bookmarkLookSchema)` en `PATCH`) | `bookmarks` |

  En `POST /bookmarks`, un `entryId` que no sea un `ObjectId` válido responde `not_found`. Así se respeta el orden de RF-16, porque el aspecto se valida antes.

### 3.5 Semilla y servidor

- **`scripts/sampleData.ts`:** `seedSampleData(userId)` hace todo en una transacción:
  1. Borra del todo los juegos, entradas y marcapáginas del usuario, incluidos los eliminados.
  2. Inserta `MOCK_GAMES` y guarda la correspondencia de cada id del mock con su nuevo `ObjectId`.
  3. Inserta `MOCK_ENTRIES` con el `gameId` traducido, el `userId` del usuario por defecto y las fechas como `Date`.

  Importa los datos con rutas relativas desde `apps/web/src/services/mock/data/`, que solo importan tipos de `contracts`. Es la única importación de la web, y lleva un comentario que explica que es temporal (RF-24).
- **`scripts/seed.ts` (CLI):**
  1. `loadEnv()`.
  2. Si `NODE_ENV === 'production'`, termina con un error.
  3. Conecta, ejecuta `ensureDefaultUser()` y `seedSampleData()`, informa de cuántos juegos y entradas cargó y desconecta.
- **`server.ts`:**
  1. `loadEnv()`.
  2. `connectDatabase()`. Si falla, imprime "No se pudo conectar a MongoDB" con el nombre del error, sin la URI, y sale con código 1.
  3. `ensureDefaultUser()`.
  4. `createApp().listen(PORT)`.

### 3.6 Herramientas y raíz

- **`apps/api/package.json`:**
  - `dev`: `tsx watch --env-file-if-exists=.env src/server.ts`
  - `seed`: `tsx --env-file-if-exists=.env src/scripts/seed.ts`
  - `typecheck`: `tsc -p tsconfig.json`
  - `test`: `vitest run`

  `--env-file-if-exists` (Node ≥ 22.9) hace que, sin `.env`, el error sea nuestro mensaje de variables que faltan (CA-2) y no el de Node.
- **`apps/api/tsconfig.json`:** extiende la base, con `lib: ["ES2023"]` y `types: ["node", "vitest/globals"]`. Incluye `src` y no usa el alias `@/`: la API usa rutas relativas para que `tsx` no necesite configuración de alias.
- **`vitest.config.ts`:**
  - `environment: 'node'`;
  - `globalSetup` arranca un `MongoMemoryReplSet` (1 nodo) y pasa su URI con `provide`;
  - `test/db.ts`: cada archivo de test usa una base con nombre propio, vacía las colecciones antes de cada test y desconecta al final;
  - `testTimeout` mayor para la primera descarga del binario.
- **Raíz:**
  - `dev:api` → `npm run dev -w @game-journal/api`;
  - `test` → `npm run test --workspaces --if-present`, que incluye web, contracts y api;
  - `typecheck` ya recorre los workspaces.
- **`eslint.config.js`:** un bloque `files: ['apps/api/**/*.ts', 'packages/contracts/**/*.ts']` con `globals.node`.
- **`.env.example`:** cada variable con un comentario, la URI y los comandos de Docker del MongoDB local y, como alternativa, la guía de Atlas en 4 pasos (RF-4). `.gitignore` ya ignora `.env` y `.env.*` y deja pasar `.env.example`.

## 4. Decisiones técnicas del plan

| Decisión | Justificación | Alternativa descartada |
|---|---|---|
| Esquemas en `contracts/src/schemas/` + `"sideEffects": false` | La web no carga Zod si solo usa tipos y `normalizeTitle` | Esquemas en los mismos archivos que los tipos (riesgo de meter Zod en el bundle de la web) |
| `z.literal([1..5])` y `z.partialRecord` | El tipo inferido es idéntico al actual (CA-5) | `z.number().int().min(1).max(5)` (cambiaría `Rating` a `number`) |
| Conversores `toX()` explícitos en cada modelo | Tipados contra `contracts`; se ve qué sale y qué no | `toJSON` con `transform` de Mongoose (implícito, sin tipos) |
| `deletedAt: null` + filtro parcial `$type: 'null'` | Los índices parciales no admiten `$exists: false`; `null` no lo borra el TTL | Campo booleano `deleted` aparte (dos campos que mantener) |
| Duplicados capturados en el servicio (`isDuplicateKeyError`) | El servicio sabe qué `duplicate_*` corresponde | Traducir en `errorHandler` por nombre de índice (acopla el manejador a los índices) |
| Id mal formado → `not_found` en un middleware | Es la regla de RF-10, igual en todas las rutas | Dejar que Mongoose lance `CastError` (queda como red de seguridad en `errorHandler`) |
| `currentUser` con el id guardado en memoria | Una sola consulta por proceso; la 011 lo sustituye entero | Consultar el usuario en cada petición |
| `syncIndexes()` al conectar | Garantiza el TTL y los parciales en la base de desarrollo y en los tests | `autoIndex` (asíncrono, no se puede esperar) |
| `--env-file-if-exists` de Node | Sin `dotenv` (constitución §6) y con nuestro mensaje si falta `.env` | `dotenv`; `--env-file` (falla si no existe el archivo) |
| Rutas relativas en la API | `tsx` y Vitest funcionan sin configurar alias | Alias `@/` (necesita configuración en `tsx`, `tsc` y Vitest) |
| Un `MongoMemoryReplSet` para todos los tests, una base por archivo | Arranca una vez; los archivos no se pisan | Un servidor por archivo (lento); un `MongoMemoryServer` sin replica set (sin transacciones) |
| Validación de la web sin cambios | La spec pide no tocar el comportamiento del frontend | Validar ya la web con los esquemas (es de la 010 o posterior) |

## 5. Dependencias nuevas

Versiones comprobadas en npm. Todas admiten Node 22.14.

| Paquete | Dónde | Versión | Para qué |
|---|---|---|---|
| `zod` | contracts, api | ^4.6.7 | Esquemas compartidos y validación de `.env` (ADR-003) |
| `express` | api | ^5.3.0 | Servidor HTTP (ADR-003) |
| `mongoose` | api | ^9.13.1 | Modelos, índices y transacciones (requiere Node ≥ 20.19) |
| `helmet` | api | ^8.3.0 | Cabeceras de seguridad (RF-6) |
| `cors` | api | ^2.8.6 | Limitar el origen (RF-6) |
| `tsx` | api (dev) | ^4.23.15 | Ejecutar TypeScript en desarrollo y en la semilla |
| `supertest` | api (dev) | ^7.3.2 | Peticiones HTTP en los tests sin abrir un puerto |
| `mongodb-memory-server` | api (dev) | ^11.4.0 | MongoDB en memoria con replica set para los tests |
| `vitest` | api, contracts (dev) | ^5.1.0 | La misma versión que la web |
| `@types/express`, `@types/cors`, `@types/supertest`, `@types/node` | api (dev) | ^5.0.6, ^2.8.19, ^7.2.1, ^22 | Tipos |

No se añade `dotenv` (lo hace Node), ni `concurrently` (es de la 010), ni ninguna librería de logging.

## 6. Impacto en documentos base

- `data-model.md` y `architecture.md`: actualizados al aprobar la spec. Al verificar se revisa `architecture.md` §5 (dependencias de la API).
- `CLAUDE.md`: al verificar se añaden los comandos (`dev:api`, `seed`), la arquitectura de la API, los problemas conocidos (binario de `mongodb-memory-server`, `--env-file-if-exists`) y que `normalizeTitle`, `TITLE_MAX` y `TEXT_MAX` viven en `contracts`.
- `README.md`: cómo configurar `.env` y arrancar la API.
- No hace falta un ADR nuevo: todo esto está dentro del ADR-003.

## 7. Estrategia de verificación

**Automática:** `npm run typecheck`, `npm run lint`, `npm test` (web + contracts + api), `npm run build` (web) y `npx prettier --check .`.

| CA | Cómo se comprueba |
|---|---|
| 1 | Manual: `npm run dev:api` con el `.env` del usuario (MongoDB local) y `GET /api/v1/health` |
| 2 | Test de `loadEnv` (falta, valor inválido, el mensaje no contiene el valor) + manual sin `.env` |
| 3 | Revisión de la estructura + test de ESLint (`no-restricted-imports`: `services/` no puede importar `express`) |
| 4 | Comandos de la raíz; build de la web con el tamaño del bundle comparado antes y después |
| 5 | `expectTypeOf` de cada tipo inferido; tests de los esquemas; typecheck de la web sin cambios |
| 6 | Tests con `supertest` de cada fila de las tablas RF-12 a RF-16 |
| 7 | Tests de `errorHandler` y de rutas: `details` por campo, id mal formado, ruta desconocida, error forzado → 500 sin `stack` |
| 8 | Comprobación en los tests de rutas: ninguna respuesta tiene `_id`, `__v`, `deletedAt`, `normalizedTitle` ni `deletedWithGame` |
| 9 | Test con dos `POST /entries` simultáneos (`Promise.all`): un 201 y un 409 |
| 10 | Test de `POST /games` con variantes de mayúsculas, acentos y espacios → 200 con el mismo id |
| 11 | Test del noveno marcapáginas → 409 `bookmark_limit` |
| 12 | Test de cascada + test de atomicidad (fallo forzado dentro de la transacción → nada cambia) |
| 13 y 14 | Tests de restaurar: mismos ids y `loggedAt`, sin marcapáginas, conflictos y `not_found` |
| 15 | Test que lee `listIndexes()` y encuentra el TTL de 604800 s |
| 16 | Test con documentos de otro `userId` insertados directamente → 404 |
| 17 | Tests de `seedSampleData` (cargas, idempotencia, conserva las preferencias) y del CLI con `NODE_ENV=production` + manual contra el MongoDB local |
| 18 | Revisión de `.env.example` y `.gitignore` |
| 19 | Los tests solo usan la URI de `globalSetup`; `loadEnv` no se llama en los tests de rutas |
| 20 | Test de `ensureDefaultUser` (crea uno; la segunda vez no) + manual al reiniciar contra el MongoDB local |
| 21 | Test de orden con "Ápex", "abzû", "Zelda" |
| 22 | Tests de esquema con 2000 y 2001 caracteres, y con mañana y pasado mañana (con la hora inyectada) |

**Checklist manual (lo hace el usuario con su MongoDB local):**
1. Copiar `.env.example` a `.env` y rellenar `MONGODB_URI`.
2. `npm run seed -w @game-journal/api`.
3. `npm run dev:api`.
4. Probar `GET /health`, `GET /games` y `GET /entries`.
5. Crear y eliminar una entrada y restaurarla.
6. Reiniciar y comprobar que no se crea otro usuario.

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| Zod acaba en el bundle de la web | `sideEffects: false` + esquemas en módulos aparte; comparar el tamaño del build. Si aun así entra, mover los esquemas a un subpath (`@game-journal/contracts/schemas`) |
| Los tipos inferidos difieren de los actuales y rompen la web | Tests `expectTypeOf` y typecheck de la web antes de seguir (bloque A) |
| `$type: 'null'` en un filtro parcial no se comporta como se espera | Se prueba en el bloque C con duplicados sobre documentos eliminados; la alternativa es un booleano `deleted` |
| `mongodb-memory-server` no descarga el binario (red, antivirus en Windows) | Documentar en `CLAUDE.md`; `MONGOMS_DOWNLOAD_DIR` o una versión fijada si hace falta |
| Compatibilidad de Mongoose 9 o Zod 4 con TypeScript 6 | Instalar y ejecutar `typecheck` en el primer bloque; si falla, fijar una versión anterior compatible y documentarlo |
| La regla de fechas depende de la hora actual | `notAfterTomorrow(now)` recibe la hora; los tests la fijan |
| Dos marcapáginas simultáneos superan el límite | Se acepta con un solo usuario; documentado. Se revisará con la autenticación |
| La semilla importa desde la web (cruza apps) | Una sola importación, en `scripts/`, comentada como temporal; se replantea en la 012 |
| Base de desarrollo inalcanzable: contenedor parado, URI mal copiada (o, con Atlas, IP no permitida) | Guía en `.env.example` y mensaje de error claro sin mostrar la URI |
