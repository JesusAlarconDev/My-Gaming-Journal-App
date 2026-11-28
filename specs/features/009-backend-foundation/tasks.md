# 009 — Backend Foundation · Tasks

- **Estado:** Implementadas

Leyenda: `[ ]` pendiente · `[x]` completada **y verificada**. No empezar sin aprobación de spec y plan.

## Bloque A — Reglas compartidas en `contracts` (RF-7b)

- [x] A1. Medir el tamaño actual del build de la web (`npm run build`, JS de `dist/assets`) y anotarlo como referencia para B8. _Verif.: tamaño anotado en este archivo._ Referencia: `index-*.js` 445,49 kB (gzip 138,17 kB).
- [x] A2. Crear `packages/contracts/src/text.ts` con `normalizeTitle`, `cleanTitle`, `TITLE_MAX` (120) y `TEXT_MAX` (2000), y exportarlo desde `index.ts`. Añadir `vitest` (dev) y el script `test` a `contracts`. _Verif.: `npm test -w @game-journal/contracts`._
- [x] A3. Mover `apps/web/src/lib/text.test.ts` a `contracts/src/text.test.ts` y añadir tests de `cleanTitle`. Borrar `apps/web/src/lib/text.ts`. _Verif.: los tests de `contracts` pasan._
- [x] A4. Cambiar las importaciones de la web (`collectionView`, `gameSearch`, `entryDraft`, `EditSecondPage`, `GameSearchCombobox`, `services/mock/index.ts`) a `@game-journal/contracts`. Quitar `TITLE_MAX`/`TEXT_MAX` de `entryDraft.ts`, sin reexportarlos. Usar `cleanTitle` en `createGame` del mock. _Verif.: `npm run typecheck`, `npm run lint` y los tests de la web pasan sin cambios en ellos._

## Bloque B — Esquemas de Zod y errores en `contracts` (RF-7, RF-8)

- [x] B1. Añadir `zod` (^4.6.7) a `contracts` y `"sideEffects": false` a su `package.json`. _Verif.: `npm install` sin errores; `npm run typecheck`._
- [x] B2. `schemas/user.ts` (`userPreferencesSchema`, `userSchema`) y `user.ts` con los tipos inferidos (`import type` del esquema). _Verif.: tests de esquema (idioma válido, `fr` rechazado) y `expectTypeOf` de `User` y `UserPreferences`._
- [x] B3. `schemas/game.ts` (`gameSchema`, `gameTitleInputSchema` con `cleanTitle`, de 1 a `TITLE_MAX`) y `game.ts` con los tipos inferidos. _Verif.: tests: título vacío, solo espacios, 120 y 121 caracteres, espacios repetidos limpiados; `expectTypeOf<Game>`._
- [x] B4. `schemas/journal-entry.ts`:
  - `ratingSchema` (`z.literal([1..5])`) y `categoryRatingsSchema` (`z.partialRecord`);
  - `journalEntrySchema`;
  - `journalEntryFieldsSchema`: textos hasta `TEXT_MAX`, fechas `z.iso.datetime()`, `completedAt ≥ startedAt`, `playtimeMinutes` entero ≥ 0;
  - `journalEntryInputSchema`: lo anterior más `gameId`;
  - y `journal-entry.ts` con los tipos inferidos.

  _Verif.: tests de cada regla de `validateEntryInput` (estado, rating 0/6/4.5/"5", categoría desconocida, orden de fechas, minutos −1/1.5) y textos de 2000 y 2001 caracteres; `expectTypeOf` de `JournalEntry`, `JournalEntryInput`, `Rating` y `CategoryRatings`._
- [x] B5. Regla `notAfterTomorrow(now)` en las fechas de `journalEntryFieldsSchema` (día UTC ≤ hoy UTC + 1), con la hora inyectable. _Verif.: tests con la hora fijada: hoy, mañana y mañana a las 23:59 Z se admiten; pasado mañana se rechaza._
- [x] B6. `schemas/bookmark.ts` (`bookmarkLookSchema`, `bookmarkInputSchema`, `bookmarkSchema`) y `bookmark.ts` con los tipos inferidos. _Verif.: tests de estilo y color desconocidos; `expectTypeOf<Bookmark>` y `<BookmarkLook>`._
- [x] B7. `errors.ts`: `API_ERROR_CODES` (los 6 del mock + `internal`), `ApiErrorCode` y `ApiErrorBody`. _Verif.: typecheck; test que comprueba que los códigos del mock (`ServiceErrorCode`) están en `API_ERROR_CODES`._
- [x] B8. Comprobar que la web compila, pasa sus tests y que su bundle no incluye Zod. _Verif.: `npm run typecheck`, tests de la web, `npm run build` y tamaño comparado con A1 (sin aumento apreciable; buscar `zod` en `dist/assets`)._ Resultado: 445,51 kB (gzip 138,26 kB), +0,02 kB; sin Zod en el bundle.

## Bloque C — Esqueleto de la API (RF-1 a RF-6, RF-9 a RF-12)

- [x] C1. Crear el workspace `apps/api` (`@game-journal/api`, ESM): `package.json` con las dependencias del plan §5, `tsconfig.json` y la estructura de carpetas del ADR-003. _Verif.: `npm install`; `npm run typecheck -w @game-journal/api` (también comprueba que Mongoose 9 y Zod 4 funcionan con TypeScript 6)._
- [x] C2. Scripts de la raíz (`dev:api`; `test` sobre todos los workspaces) y bloque de ESLint para `apps/api` y `contracts` con `globals.node`. Regla `no-restricted-imports` que impide importar `express` desde `apps/api/src/services/`. _Verif.: `npm run lint`; un import de prueba de `express` en un servicio hace fallar el lint (y se quita)._
- [x] C3. `config/env.ts`: `loadEnv(source)` con Zod (`NODE_ENV`, `PORT`, `MONGODB_URI`, `CORS_ORIGIN` y sus valores por defecto). _Verif.: tests: valores válidos; falta `MONGODB_URI`; URI con otro esquema; `PORT` no numérico; el mensaje nombra la variable y no contiene su valor (CA-2)._
- [x] C4. `errors/ApiError.ts` (código → estado HTTP del ADR-003 §5) y `middlewares/errorHandler.ts` (`ApiError`, JSON mal formado → 400, cuerpo grande → 413 `invalid`, `CastError` → 404, otro → 500 `internal` sin traza). _Verif.: tests con `supertest` sobre una app mínima con rutas que lanzan cada caso; el 500 no contiene `stack`._
- [x] C5. `middlewares/validate.ts`: `validateBody(schema)` (cambia `req.body` por el resultado; `details` con `field` y `message`) y `validateObjectId(param)` → `not_found`. _Verif.: tests: campo desconocido eliminado, `details` con ruta `categoryRatings.music`, cuerpo vacío, array, `{ "$gt": "" }` → 400, id `abc` → 404._
- [x] C6. `app.ts` con `createApp({ corsOrigin })`: helmet, cors, `express.json({ limit: '100kb' })`, `/api/v1` con `GET /health`, `notFound` y `errorHandler`. _Verif.: tests: `GET /api/v1/health` → 200 `{ status: 'ok' }`; ruta desconocida → 404 `not_found`; cabeceras de helmet presentes y sin `X-Powered-By`; CORS solo con el origen configurado._

## Bloque D — Persistencia e infraestructura de tests (RF-17 a RF-21, RF-26)

- [x] D1. Infraestructura de tests: `vitest.config.ts` (`node`, `globalSetup` con `MongoMemoryReplSet` de 1 nodo, `provide` de la URI), `test/db.ts` (base por archivo, vaciar colecciones antes de cada test, desconectar) y `test/factories.ts`. _Verif.: un test que conecta, escribe y lee un documento; los tests no leen `MONGODB_URI` del entorno (CA-19)._
- [x] D2. `config/database.ts`: `connectDatabase(uri)` con `syncIndexes()` en todos los modelos y `disconnectDatabase()`. _Verif.: lo usan los tests de D3._
- [x] D3. Modelos `User`, `Game`, `JournalEntry` y `Bookmark` con los campos e índices del plan §3.3 (`deletedAt: null` por defecto, únicos parciales con `$type: 'null'`, TTL de 604800 s en juegos y entradas). _Verif.: tests:_
  - _`listIndexes()` incluye el TTL de 604800 s (CA-15);_
  - _insertar dos activos duplicados falla;_
  - _uno eliminado y uno activo con la misma clave sí se pueden insertar. Esto valida el filtro `$type: 'null'`; si no funciona, se cambia a un booleano y se anota aquí._
- [x] D4. Conversores `toUser`, `toGame`, `toEntry` y `toBookmark`, que devuelven los tipos de `contracts`. _Verif.: tests: `id` en texto, fechas ISO, sin `_id`, `__v`, `userId` del juego, `normalizedTitle`, `deletedAt`, `deletedWithGame` ni propiedades `undefined`; el resultado pasa el esquema de `contracts` (CA-8)._
- [x] D5. `errors/mongoErrors.ts`: `isDuplicateKeyError(err)`. _Verif.: test con un insert duplicado real._

## Bloque E — Usuario (RF-13, RF-23, RF-25)

- [x] E1. `users.service`: `ensureDefaultUser()` ("Alex", sin preferencias; no crea otro si ya hay usuarios), `defaultUserId()`, `getUser()` y `updatePreferences()` (combina con `$set`). _Verif.: tests del servicio: base vacía → crea uno; segunda llamada → el mismo (CA-20); combinar preferencias._
- [x] E2. `middlewares/currentUser.ts` y `types/express.d.ts` (`req.userId`). _Verif.: test: una ruta de prueba recibe el id del usuario por defecto._
- [x] E3. Controlador y rutas de usuario: `GET /users/me` y `PATCH /users/me/preferences`. _Verif.: tests con `supertest`: 200 `User`; `{}` → 200 sin cambios; `locale: 'en'` → guardado; `locale: 'fr'` → 400 `invalid` con `details`; campo desconocido ignorado._

## Bloque F — Juegos (RF-14)

- [x] F1. `games.service`: `list` (alfabético por `normalizedTitle`), `get` y `create` (`{ game, created }`; devuelve el existente activo; ignora los eliminados). _Verif.: tests: orden "Ápex", "abzû", "Zelda" (CA-21); título repetido con mayúsculas, acentos y espacios → el mismo id (CA-10); título de un juego eliminado → se crea uno nuevo; dos creaciones simultáneas no duplican._
- [x] F2. `games.service.remove`: en una transacción, `deletedAt` al juego y a su entrada activa (`deletedWithGame: true`), y borrado del marcapáginas. _Verif.: test de cascada (CA-12); eliminar dos veces → `not_found`._
- [x] F3. `games.service.restore`: en una transacción, comprueba el título (`duplicate_game`) y devuelve el juego y la entrada eliminada con él, pero no una entrada eliminada antes por separado. _Verif.: tests: mismos ids (CA-13); el marcapáginas no vuelve; conflicto de título → `duplicate_game`; restaurar dos veces → `not_found`; juego activo → `not_found` (CA-14)._
- [x] F4. Controlador y rutas de juegos (`GET /games`, `GET /games/:id`, `POST /games`, `DELETE /games/:id`, `POST /games/:id/restore`). _Verif.: tests con `supertest` de cada fila de la tabla RF-14: 201/200 en `POST`, 204 en `DELETE`, 404 con id mal formado o desconocido, 400 con título vacío o de 121 caracteres (CA-6, CA-7)._

## Bloque G — Entradas (RF-15)

- [x] G1. `entries.service`: `list` (por `loggedAt` descendente) y `create` (`loggedAt` del servidor, `images: []`; juego activo o `not_found`; sin entrada activa o `duplicate_entry`). _Verif.: tests: orden; juego eliminado → `not_found`; segunda entrada → `duplicate_entry`; dos creaciones simultáneas → una correcta y un `duplicate_entry` (CA-9)._
- [x] G2. `entries.service.update` con `writtenFields` (lo vacío se quita con `$unset`; se conservan `id`, juego, `loggedAt`, `images` y `suggestedGames`). _Verif.: tests: vaciar la reseña la quita; `gameId` en el cuerpo se ignora; entrada desconocida → `not_found`._
- [x] G3. `entries.service.remove` (transacción: `deletedAt` + borrado del marcapáginas) y `restore` (eliminada, juego activo, sin otra entrada activa). _Verif.: tests: mismo `id` y `loggedAt` (CA-13); el marcapáginas no vuelve; juego eliminado después → `not_found`; otra entrada activa → `duplicate_entry` (CA-14)._
- [x] G4. Controlador y rutas de entradas (`GET`, `POST /entries`, `PUT`, `DELETE /entries/:id`, `POST /entries/:id/restore`). _Verif.: tests con `supertest` de cada fila de la tabla RF-15, más cuerpo con `rating: "5"` → 400 con `details`, fecha de pasado mañana → 400, reseña de 2001 caracteres → 400 (CA-6, CA-7, CA-22)._

## Bloque H — Marcapáginas (RF-16)

- [x] H1. `bookmarks.service`: `list`, `add` (orden: aspecto, entrada activa, duplicado, límite), `update` y `remove`. _Verif.: tests: entrada eliminada → `not_found`; segundo marcapáginas en la misma entrada → `duplicate_bookmark`; el noveno → `bookmark_limit` (CA-11); quitar uno inexistente → `not_found`._
- [x] H2. Controlador y rutas de marcapáginas (`GET`, `POST /bookmarks`, `PATCH`, `DELETE /bookmarks/:entryId`). _Verif.: tests con `supertest` de cada fila de la tabla RF-16, más estilo desconocido → 400 antes de comprobar la entrada (CA-6)._

## Bloque I — Reglas transversales

- [x] I1. Atomicidad: forzar un fallo dentro de la transacción de eliminar un juego (por ejemplo, un `vi.spyOn` que lanza al borrar el marcapáginas). _Verif.: test: el juego y la entrada siguen activos y el marcapáginas sigue ahí (CA-12)._
- [x] I2. Datos de cada usuario: documentos de otro `userId` insertados directamente no aparecen en las listas, y leerlos, editarlos, eliminarlos o restaurarlos responde 404. _Verif.: tests con `supertest` en juegos, entradas y marcapáginas (CA-16)._
- [x] I3. Ninguna respuesta lleva campos internos. _Verif.: helper de los tests de rutas que revisa cada cuerpo de respuesta (sin `_id`, `__v`, `deletedAt`, `normalizedTitle` ni `deletedWithGame`) (CA-8)._

## Bloque J — Semilla, servidor y configuración (RF-3 a RF-5, RF-24)

- [x] J1. `scripts/sampleData.ts`: `seedSampleData(userId)` en una transacción (borra los datos del usuario, también los eliminados; inserta `MOCK_GAMES` y `MOCK_ENTRIES` con los ids traducidos), importando los datos de la web con un comentario de excepción temporal. _Verif.: tests: carga el mismo número de juegos y entradas que el mock; cada entrada apunta a su juego; ejecutar dos veces deja lo mismo; conserva las preferencias (CA-17)._
- [x] J2. `scripts/seed.ts` (CLI): se niega con `NODE_ENV=production`; si no, `ensureDefaultUser()` + `seedSampleData()` e informa de lo cargado. _Verif.: test del rechazo en producción (lógica en una función exportable); el resto, manual en K3._
- [x] J3. `server.ts`: `loadEnv` → `connectDatabase` (si falla: mensaje sin la URI y salida con código 1) → `ensureDefaultUser` → `listen`. Scripts `dev` y `seed` con `--env-file-if-exists=.env`. _Verif.: manual: sin `.env`, el mensaje nombra `MONGODB_URI` (CA-2); con una URI a un host inexistente, el mensaje no muestra la URI._
- [x] J4. `apps/api/.env.example` con todas las variables comentadas y la guía de la base de desarrollo (MongoDB local en Docker; Atlas como alternativa); comprobar que `.env` está ignorado. _Verif.: revisión; `git check-ignore apps/api/.env` (CA-18)._

## Bloque K — Verificación

- [x] K1. `npm run typecheck`, `npm run lint`, `npm test` (web + contracts + api), `npm run build` y `npx prettier --check .` pasan desde la raíz (CA-4). _Verif.: comandos._
- [x] K2. Revisión de la estructura de `apps/api` frente al ADR-003 y de que ningún servicio importa Express (CA-3). _Verif.: revisión + lint (C2)._
- [x] K3. **Manual con el MongoDB local (usuario):**
  1. Copiar `.env.example` a `.env` y rellenar `MONGODB_URI`.
  2. `npm run seed -w @game-journal/api`.
  3. `npm run dev:api`.
  4. Probar `GET /api/v1/health`, `GET /games` y `GET /entries`.
  5. Crear, eliminar y restaurar una entrada.
  6. Reiniciar y comprobar con `GET /users/me` que el usuario es el mismo.

  _Verif.: manual (usuario) (CA-1, CA-17, CA-20)._ Resultado (2026-11-28): el usuario ejecutó la colección de Postman con las 52 peticiones y las 122 comprobaciones pasaron, contra el MongoDB local.
- [x] K4. Recorrer los 22 criterios de aceptación de la spec y anotar con qué tarea o test se cumple cada uno. _Verif.: tabla en el informe de verificación._
- [x] K5. Accesibilidad y responsive: no aplican (sin cambios de interfaz). Comprobar que la web se comporta igual: la app arranca con el mock y la Colección busca títulos con acentos como antes. _Verif.: tests de la web + revisión manual rápida (usuario)._
- [x] K6. Documentos: `CLAUDE.md` (comandos `dev:api` y `seed`, arquitectura de la API, reglas en `contracts`, problemas conocidos), `README.md` (configurar `.env` y arrancar la API), `architecture.md` §5, y estado `Implementada` / `Implementado` / `Implementadas` de spec, plan y tareas. _Verif.: revisión._
