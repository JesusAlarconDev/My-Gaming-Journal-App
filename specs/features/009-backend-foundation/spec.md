# 009 — Backend Foundation · Spec

- **Estado:** Implementada
- **Fase:** 3 — Backend Integration

## 1. Objetivo

Crear la API de Game Journal (`apps/api`) siguiendo el ADR-003: Express 5, TypeScript y Mongoose sobre MongoDB (en desarrollo, local en Docker), organizada por capas. Ofrece los endpoints que el frontend ya usa a través de su capa de servicios (usuario, juegos, entradas y marcapáginas), con validación, el formato de error único y las mismas reglas de negocio que hoy cumple el servicio mock. El frontend **no** se conecta todavía: eso es la feature 010.

## 2. Contexto

Primera feature de la Fase 3. Las features 001 a 008 construyeron el frontend sobre una interfaz de servicios (`apps/web/src/services/types.ts`) con un mock que guarda en `localStorage` (ADR-001, ADR-002). Esa interfaz y el mock son la **especificación de comportamiento** de la API: mismas operaciones, mismas reglas y mismos códigos de error. Así, en la 010, cambiar el mock por servicios HTTP no obliga a tocar las vistas.

La arquitectura (estructura por capas, Zod, formato de error, borrado lógico, transacciones, usuario fijo, semilla, configuración y tests) está decidida en el **ADR-003**; esta spec fija el alcance y el comportamiento. Ver también `prd.md` §7 (tabla de fases), `architecture.md` y `data-model.md`.

## 3. User stories

- Como jugador, quiero que mis entradas, juegos, marcapáginas y preferencias se guarden en una base de datos real, para no perderlos al cambiar de navegador o borrar sus datos (se hará efectivo al conectar el frontend en la 010).
- Como jugador, quiero que la API cumpla las mismas reglas que la app ya cumple (una entrada por juego, títulos sin repetir, 8 marcapáginas como mucho), para que la app se comporte igual con la API.
- Como jugador, quiero poder deshacer una eliminación igual que ahora.
- Como desarrollador, quiero endpoints que respondan siempre con el mismo formato de error y los mismos códigos que el mock, para conectar el frontend en la 010 sin cambiar cómo las vistas tratan los errores.
- Como desarrollador, quiero cargar datos de ejemplo en mi base de desarrollo con un comando, y que producción empiece vacía.
- Como desarrollador, quiero tener una base de datos de desarrollo con pocos comandos y configurar la conexión solo rellenando un `.env` a partir de `.env.example`.

## 4. Requisitos funcionales

### Estructura y configuración

**RF-1 Workspace de la API.** Nuevo workspace `apps/api` (`@game-journal/api`, ESM) con la estructura por capas del ADR-003 §2 (`config/`, `middlewares/`, `errors/`, `models/`, `services/`, `controllers/`, `routes/`, `scripts/`, `app.ts`, `server.ts`). Cada capa solo usa lo que le permite la tabla del ADR-003. Scripts del workspace: `dev` (`tsx` en modo watch con `--env-file`), `typecheck`, `test` y `seed`.

**RF-2 Scripts de la raíz.** `npm run typecheck`, `npm run lint` y `npm test` desde la raíz incluyen la API. Se añade `npm run dev:api` para arrancarla; `npm run dev` sigue arrancando solo la web (arrancar las dos a la vez es de la 010).

**RF-3 Configuración validada.** `config/env.ts` lee y valida con Zod `NODE_ENV`, `PORT` (3000 por defecto), `MONGODB_URI` y `CORS_ORIGIN`. Si falta una variable obligatoria o tiene un valor no válido, la API no arranca y dice qué variable falla, sin mostrar su valor.

**RF-4 `.env.example` y base de desarrollo.** `apps/api/.env.example` documenta cada variable con un valor de ejemplo. Para `MONGODB_URI`:
- **Opción recomendada:** la URI del MongoDB local (`mongodb://localhost:27017/game-journal?replicaSet=rs0&directConnection=true`), que el usuario copia en su `.env`, y los comandos de Docker para crearlo como replica set de un nodo (crear el contenedor, iniciar el replica set y comprobar que es `PRIMARY`).
- **Alternativa:** los pasos para Atlas (crear el cluster M0, el usuario de la base de datos, permitir la IP en *Network Access* y copiar la cadena de conexión).

El `.env` real está en `.gitignore`.

**RF-5 Conexión a MongoDB.** `server.ts` conecta con `MONGODB_URI` antes de escuchar en `PORT`. Si la conexión falla, la API termina con un mensaje claro y sin mostrar la cadena de conexión. `app.ts` crea la app sin conectar ni escuchar, para los tests.

**RF-6 Seguridad básica.** `helmet`, `cors` limitado a `CORS_ORIGIN`, `express.json` con límite de tamaño, y ninguna traza ni detalle interno en las respuestas (ADR-003 §9).

### Contratos

**RF-7 Esquemas de Zod en `contracts`.** `packages/contracts` define con Zod los esquemas de lo que la API recibe y devuelve: `JournalEntryInput` (crear) y sus campos editables (actualizar), el título de un juego nuevo, `BookmarkLook` y `UserPreferences`. Los tipos actuales se obtienen de los esquemas (`z.infer`) **sin cambiar su forma**: el frontend sigue compilando y sus tests pasan sin cambios. Las reglas del esquema de una entrada son las de `validateEntryInput` del frontend:
- `status` es uno de los cinco estados.
- `rating` y cada valor de `categoryRatings` son enteros de 1 a 5, y las categorías son las cuatro conocidas.
- `startedAt` y `completedAt` son fechas ISO, con `completedAt ≥ startedAt`.
- `playtimeMinutes` es un entero ≥ 0.

Además, la API aplica dos reglas que hoy solo comprueba el formulario:
- `review`, `likedText` y `dislikedText` tienen como mucho `TEXT_MAX` (2000) caracteres.
- `startedAt` y `completedAt` no pueden ser días futuros, con **un día de margen**: se admite hasta el día siguiente al actual en UTC. El margen existe porque el frontend guarda el día local a medianoche UTC, y en zonas horarias por delante de UTC ese día puede ser "mañana" para el servidor.

**RF-7b Reglas compartidas en `contracts`.** `normalizeTitle`, `TITLE_MAX` (120) y `TEXT_MAX` (2000) pasan de `apps/web/src/lib` a `packages/contracts`, y la web los importa desde ahí. Es solo un cambio de sitio: el comportamiento del frontend no cambia. Así la API y la web no duplican reglas.

**RF-8 Errores en `contracts`.** `contracts` exporta los códigos de error de la API (`invalid`, `not_found`, `duplicate_entry`, `duplicate_game`, `duplicate_bookmark`, `bookmark_limit`, `internal`) y el tipo del cuerpo de error `{ error: { code, message, details? } }`, para que la 010 los use.

### Formato de las respuestas

**RF-9 Respuestas correctas.** JSON sin envoltorio: el recurso o la lista. Los ids son `ObjectId` expuestos como `id` (texto), sin `_id`, `__v`, `deletedAt` ni campos internos. Las fechas son texto ISO. Los objetos tienen exactamente la forma de los tipos de `contracts` (`User`, `Game`, `JournalEntry`, `Bookmark`).

**RF-10 Errores.** Cualquier error responde con `{ error: { code, message, details? } }` y el estado HTTP del ADR-003 §5:
- `invalid` → 400. `details` lista cada campo que falla: `field`, como ruta (`categoryRatings.music`), y `message`.
- `not_found` → 404. También para un id mal formado y para una ruta desconocida.
- `duplicate_entry`, `duplicate_game`, `duplicate_bookmark` y `bookmark_limit` → 409.
- `internal` → 500, que se registra en la consola del servidor.

Un JSON mal formado responde `invalid`. Un cuerpo que supera el límite de tamaño responde 413 con el código `invalid`.

**RF-11 Campos desconocidos.** Los campos del cuerpo que no están en el esquema **se ignoran** y no se guardan, como hace hoy el mock con las preferencias y el aspecto de un marcapáginas.

### Endpoints

Todos bajo `/api/v1` y siempre sobre los datos del usuario actual (RF-25).

**RF-12 Salud.** `GET /health` → 200 `{ "status": "ok" }`.

**RF-13 Usuario.**

| Método y ruta | Cuerpo | Correcto | Errores |
|---|---|---|---|
| `GET /users/me` | — | 200 `User` | — |
| `PATCH /users/me/preferences` | `UserPreferences` | 200 `User` actualizado | `invalid` (idioma desconocido) |

`PATCH` **combina** los cambios con las preferencias guardadas, como `updatePreferences`.

**RF-14 Juegos.**

| Método y ruta | Cuerpo | Correcto | Errores |
|---|---|---|---|
| `GET /games` | — | 200 `Game[]` | — |
| `GET /games/:id` | — | 200 `Game` | `not_found` |
| `POST /games` | `{ title }` | 201 `Game` nuevo · 200 `Game` existente | `invalid` |
| `DELETE /games/:id` | — | 204 | `not_found` |
| `POST /games/:id/restore` | — | 200 `Game` | `not_found`, `duplicate_game` |

- **Orden de `GET /games`:** alfabético por título normalizado, es decir, sin distinguir mayúsculas ni acentos (`normalizeTitle`). La Colección sigue ordenando en el cliente según el orden que elija el usuario.
- **Crear (`createGame`):**
  - El título se recorta y los espacios repetidos se juntan en uno.
  - Si queda vacío o supera 120 caracteres → `invalid`.
  - Si ya existe un juego **no eliminado** con el mismo título normalizado (sin distinguir mayúsculas, acentos ni espacios), se devuelve ese juego con 200 y no se crea nada.
  - Un juego nuevo se crea con `platforms` y `genres` vacíos y sin portada.
- **Eliminar** un juego elimina también su entrada y el marcapáginas de esa entrada, en una sola transacción (RF-21).
- **Restaurar** devuelve el juego tal cual (mismo `id`) y la entrada que se eliminó **con él**, pero no una entrada que se hubiera eliminado antes por separado. Responde `duplicate_game` si ya existe un juego no eliminado con el mismo título normalizado, y `not_found` si el juego no existe o no está eliminado.

**RF-15 Entradas.**

| Método y ruta | Cuerpo | Correcto | Errores |
|---|---|---|---|
| `GET /entries` | — | 200 `JournalEntry[]`, de más reciente a más antigua por `loggedAt` | — |
| `POST /entries` | `JournalEntryInput` | 201 `JournalEntry` | `invalid`, `not_found` (juego), `duplicate_entry` |
| `PUT /entries/:id` | `JournalEntryInput` sin `gameId` | 200 `JournalEntry` | `invalid`, `not_found` |
| `DELETE /entries/:id` | — | 204 | `not_found` |
| `POST /entries/:id/restore` | — | 200 `JournalEntry` | `not_found`, `duplicate_entry` |

- **Crear:**
  - La API añade `id`, `userId`, `loggedAt` (el momento de guardar) e `images: []`.
  - El juego tiene que existir y no estar eliminado; si no → `not_found`.
  - Si el juego ya tiene una entrada no eliminada → `duplicate_entry`.
- **Actualizar** sustituye lo que escribió el jugador, como `updateEntry`:
  - Un campo vacío o ausente desaparece de la entrada.
  - El `id`, el juego, `loggedAt`, `images` y `suggestedGames` no cambian.
  - Si el cuerpo trae un `gameId`, se ignora (RF-11).
- **Eliminar** una entrada no toca su juego y borra su marcapáginas, en una sola transacción.
- **Restaurar** devuelve la entrada tal cual (mismo `id` y misma `loggedAt`). Responde `not_found` si no hay nada que restaurar o si su juego ya no existe, y `duplicate_entry` si el juego tiene ya otra entrada.

**RF-16 Marcapáginas.**

| Método y ruta | Cuerpo | Correcto | Errores |
|---|---|---|---|
| `GET /bookmarks` | — | 200 `Bookmark[]` (sin orden: lo decide el libro) | — |
| `POST /bookmarks` | `{ entryId, style, color }` | 201 `Bookmark` | `invalid`, `not_found` (entrada), `duplicate_bookmark`, `bookmark_limit` |
| `PATCH /bookmarks/:entryId` | `{ style, color }` | 200 `Bookmark` | `invalid`, `not_found` |
| `DELETE /bookmarks/:entryId` | — | 204 | `not_found` |

Las comprobaciones de `POST` van en este orden, como en el mock:
1. Estilo y color válidos → si no, `invalid`.
2. La entrada existe y no está eliminada → si no, `not_found`.
3. La entrada no tiene ya un marcapáginas → si no, `duplicate_bookmark`.
4. Hay menos de `BOOKMARK_LIMIT` (8) → si no, `bookmark_limit`.

### Persistencia y reglas

**RF-17 Modelos.** Modelos de Mongoose para `User`, `Game`, `JournalEntry` y `Bookmark`, con los campos de `contracts` y, además:
- `userId` en `Game`, porque cada juego pertenece a un usuario (ADR-003 §8).
- `normalizedTitle` en `Game`.
- `deletedAt` en `Game` y `JournalEntry`.
- Una marca que indica qué entrada se eliminó junto con su juego.

Los campos internos no aparecen en las respuestas (RF-9).

**RF-18 Índices.** Índices únicos **parciales**, que solo cubren los documentos no eliminados:
- entrada por (`userId`, `gameId`)
- juego por (`userId`, `normalizedTitle`)
- marcapáginas por (`userId`, `entryId`)

Si dos peticiones simultáneas chocan en uno de estos índices, la respuesta es el código de conflicto correspondiente, no `internal`.

**RF-19 Borrado lógico.** Eliminar un juego o una entrada pone `deletedAt` y no borra el documento. Todas las lecturas y comprobaciones ignoran lo eliminado. Los marcapáginas se borran del todo y restaurar su entrada **no** los devuelve.

**RF-20 Borrado definitivo a la semana.** Un índice TTL sobre `deletedAt` borra de forma definitiva los juegos y entradas eliminados hace más de 7 días. Mientras existan se pueden restaurar: la interfaz limita "Deshacer" a 10 s, la API no (ADR-003 §6).

**RF-21 Transacciones.** Eliminar un juego (juego + entrada + marcapáginas), eliminar una entrada (entrada + marcapáginas) y restaurar un juego (juego + su entrada) se hacen en una transacción: o se aplica todo o nada.

**RF-22 Fechas.** `loggedAt` y `createdAt` los pone el servidor. `startedAt` y `completedAt` se guardan como llegan si cumplen RF-7: fechas válidas, en orden, y no futuras con un día de margen.

### Usuario y datos de ejemplo

**RF-23 Usuario fijo.** Al arrancar, si la base no tiene ningún usuario, la API crea uno **por defecto**, con el mismo nombre del usuario de ejemplo del mock y sin preferencias. Si ya hay usuarios, no crea nada. El middleware `currentUser` pone el id de ese usuario en `req.userId`, y todas las consultas filtran por él. Funciona con una base vacía (producción) y sin semilla. La autenticación (011) sustituirá el middleware y esta creación automática, sin tocar servicios ni modelos.

**RF-24 Semilla de desarrollo.** `npm run seed -w @game-journal/api` carga los datos de ejemplo **del mock** (`apps/web/src/services/mock/data/`) en el usuario por defecto:
- Los juegos, con sus datos y portadas (rutas `/mock/covers/…`, que sirve la web).
- Las entradas, con sus capturas de ejemplo y `suggestedGames`, enlazadas a los juegos con sus nuevos `ObjectId`.
- Importar desde `apps/web` es una **excepción temporal**: la API no importa nada de la web fuera de este script. Se replanteará con el proveedor de juegos (012).

**La semilla reinicia:** borra del todo los juegos, entradas y marcapáginas del usuario por defecto (también los eliminados) y vuelve a cargar los de ejemplo. Conserva el usuario y sus preferencias, igual que "Restaurar los datos de ejemplo" del mock. Ejecutarla dos veces deja el mismo resultado. **Se niega a ejecutarse** con `NODE_ENV=production`.

**RF-25 Datos de cada usuario.** Todo recurso pertenece a un usuario. Un recurso de otro usuario se trata como inexistente (`not_found`). Hoy solo hay un usuario, pero la regla queda probada para la 011.

### Tests

**RF-26 Tests de la API.** Vitest + `supertest` contra `app.ts` sobre `mongodb-memory-server` (`MongoMemoryReplSet`), nunca contra Atlas. Cubren:
- cada endpoint, en el caso correcto y en cada error de su tabla;
- el formato de error;
- las transacciones de eliminar;
- restaurar;
- los índices ante duplicados;
- la validación de la configuración;
- que la semilla no se ejecuta en producción.

Los servicios se prueban también sin HTTP.

## 5. Requisitos no funcionales

- **Arquitectura:** las capas y reglas del ADR-003. Ninguna regla de negocio en rutas ni controladores, y ninguna referencia a `req`/`res` en `services/`.
- **Equivalencia con el mock:** cada regla y cada código de error de `services/types.ts` tiene su equivalente en la API, con un test.
- **Seguridad:**
  - Secretos solo en `.env`, que está en `.gitignore`.
  - Ningún secreto ni cadena de conexión en logs o respuestas.
  - Validación de toda entrada externa: `body`, `params` y configuración.
  - Zod impide que lleguen operadores de MongoDB en lugar de valores.
- **Calidad:** TypeScript estricto sin `any`, ESLint y Prettier sobre la API, y `typecheck`, `lint` y `test` en verde desde la raíz.
- **Dependencias:** solo las que justifique el plan para esta feature (constitución §6). Nada de autenticación, almacenamiento de imágenes ni proveedor.
- **Rendimiento:** las consultas usan índices por `userId`. La paginación llega en otra spec.
- **Frontend intacto:** la web sigue funcionando con el mock. Su único cambio es importar `normalizeTitle`, `TITLE_MAX` y `TEXT_MAX` desde `contracts` (RF-7b). `build`, `typecheck`, `lint` y sus tests pasan sin cambios de comportamiento.

## 6. Criterios de aceptación

1. Con un `.env` válido, `npm run dev:api` arranca la API conectada al MongoDB de desarrollo (local en Docker), y `GET /api/v1/health` responde 200.
2. Sin `MONGODB_URI` (o con un valor no válido), la API no arranca y el mensaje nombra la variable sin mostrar su valor.
3. `apps/api` tiene la estructura por capas del ADR-003, y ningún servicio importa Express.
4. `npm run typecheck`, `npm run lint`, `npm test` y `npx prettier --check .` pasan desde la raíz, con la API incluida. El frontend compila y sus tests pasan sin cambios.
5. Los tipos de `contracts` salen de esquemas de Zod y conservan su forma. `normalizeTitle`, `TITLE_MAX` y `TEXT_MAX` viven en `contracts` y la web los importa de ahí.
6. Cada endpoint de RF-12 a RF-16 responde con el estado y el cuerpo de su tabla, comprobado con tests.
7. Todo error tiene la forma `{ error: { code, message, details? } }`. Una petición no válida responde 400 `invalid` con `details` por campo. Un id mal formado o una ruta desconocida responden 404 `not_found`. Un error inesperado responde 500 `internal` sin traza.
8. Ninguna respuesta contiene `_id`, `__v`, `deletedAt` ni campos internos.
9. Crear una segunda entrada para el mismo juego responde 409 `duplicate_entry`, también si las dos peticiones llegan a la vez.
10. Crear un juego con un título que ya existe sin distinguir mayúsculas, acentos ni espacios devuelve el existente con 200.
11. El noveno marcapáginas responde 409 `bookmark_limit`.
12. Eliminar un juego elimina su entrada y su marcapáginas. Si una parte falla, no se elimina nada.
13. Restaurar un juego devuelve el juego y su entrada con los mismos ids. Restaurar una entrada conserva su `id` y su `loggedAt`. El marcapáginas no vuelve.
14. Restaurar responde `duplicate_game` o `duplicate_entry` cuando hay conflicto, y `not_found` cuando no hay nada que restaurar.
15. Existe el índice TTL de 7 días sobre `deletedAt`.
16. Un recurso de otro usuario responde 404 `not_found`.
17. `npm run seed -w @game-journal/api` carga los datos de ejemplo del mock en la base de desarrollo. Ejecutarla dos veces deja los mismos datos, y conserva las preferencias. Se niega con `NODE_ENV=production`.
18. `.env.example` documenta todas las variables, la URI y los comandos del MongoDB local y, como alternativa, los pasos de Atlas; `.env` está en `.gitignore`.
19. Los tests no se conectan a ninguna base externa (ni la local de Docker ni Atlas): usan su MongoDB en memoria.
20. Con una base vacía, la API crea el usuario por defecto al arrancar y `GET /users/me` lo devuelve. Al volver a arrancar no crea otro.
21. `GET /games` devuelve los juegos en orden alfabético, sin distinguir mayúsculas ni acentos.
22. Una reseña o texto de más de 2000 caracteres responde 400 `invalid`. Un `startedAt` o `completedAt` posterior a mañana (UTC) también. Mañana se admite.

## 7. Casos límite

- Ids mal formados (`/games/abc`) → 404 `not_found`, no 500.
- Cuerpo vacío, que no es JSON o que es un array en vez de un objeto → 400 `invalid`.
- Campos con tipo equivocado (`rating: "5"`, `rating: 4.5`, `playtimeMinutes: -1`) → 400 con `details`.
- Un objeto donde se espera texto (`{ "title": { "$gt": "" } }`) → 400 `invalid`.
- `completedAt` anterior a `startedAt` → 400.
- `startedAt` igual a mañana en UTC → se admite. Pasado mañana → 400.
- Reseña de exactamente 2000 caracteres → se admite. Con 2001 → 400.
- Semilla sobre una base con datos propios del usuario por defecto → se borran y quedan solo los de ejemplo. Las preferencias se conservan.
- Semilla sobre una base vacía → crea el usuario por defecto, igual que la API al arrancar, y carga los datos de ejemplo.
- Título de juego con solo espacios → 400. Con 121 caracteres → 400. Con espacios repetidos → se guarda limpio.
- Crear un juego con el título de un juego **eliminado** → se crea uno nuevo. Restaurar después el eliminado → 409 `duplicate_game`.
- Crear la entrada de un juego eliminado → 404 `not_found`.
- Restaurar una entrada cuyo juego se eliminó después → 404 `not_found`.
- Restaurar dos veces seguidas lo mismo → la segunda responde `not_found`.
- Eliminar dos veces lo mismo → la segunda responde `not_found`.
- Restaurar algo eliminado hace más de 7 días (ya purgado) → `not_found`.
- Poner un marcapáginas en una entrada eliminada → `not_found`.
- Actualizar una entrada vaciando la reseña → la reseña desaparece de la entrada.
- `PATCH /users/me/preferences` con `{}` → 200 sin cambios. Con `locale: "fr"` → 400.
- Petición con un campo desconocido → se ignora (RF-11).
- La base de datos no responde al arrancar (contenedor parado, URI mal escrita) → la API termina con un mensaje claro. Si se cae después → las peticiones responden 500 `internal`.

## 8. Dependencias

- **ADR-003** (aprobado).
- Docker Desktop, para el MongoDB local de desarrollo (o, como alternativa, un cluster de MongoDB Atlas M0), configurado por el usuario.
- Node 22.14 (admite `--env-file`).
- `mongodb-memory-server` descarga un binario de MongoDB la primera vez que corren los tests: necesita conexión a internet en ese momento.
- Dependencias nuevas, a justificar en el plan:
  - en la API: `express` 5, `mongoose`, `helmet`, `cors`
  - en `contracts`: `zod`
  - en desarrollo: `tsx`, `supertest`, `mongodb-memory-server` y los tipos que hagan falta

## 9. Fuera de alcance

- Conectar el frontend a la API: servicios HTTP, proxy de Vite, `SandboxService`, aviso de almacenamiento y arrancar web y API a la vez. Es la feature 010.
- Cualquier cambio de comportamiento o de interfaz en el frontend. Solo cambia de dónde importa tres reglas (RF-7b).
- Migrar los datos de `localStorage` (ADR-002).
- Autenticación, registro, sesiones, varios usuarios reales y límite de peticiones (011).
- Proveedor externo de juegos y cambios en los campos de `Game` (012).
- Subir o editar capturas e imágenes (013). `images` solo llega con la semilla.
- Editar los datos de un juego, y escribir `suggestedGames`.
- "Restaurar los datos de ejemplo" desde la API.
- Paginación (otra spec).
- Build de producción, despliegue, Docker, logging estructurado y OpenAPI.
- Traducir los datos de los juegos.

## 10. Decisiones

| Tema | Decisión | Motivo |
|---|---|---|
| Usuario fijo | La API crea un usuario por defecto al arrancar si la base no tiene ninguno (RF-23) | Respuesta del usuario en la clarificación. Funciona con la base vacía y sin semilla, sin variables nuevas; la 011 solo sustituye el middleware |
| Datos de ejemplo | La semilla los toma del mock de la web (RF-24), como excepción temporal | Respuesta del usuario: evita duplicarlos mientras no haya proveedor (012) |
| Semilla con datos existentes | Reinicia los datos del usuario por defecto y conserva sus preferencias; si no existe el usuario, lo crea igual que la API | Decidido por el agente a petición del usuario: es idempotente y equivale a "Restaurar los datos de ejemplo" del mock |
| Fechas futuras | La API las rechaza, con un día de margen (RF-7) | Respuesta del usuario; el margen cubre las zonas horarias por delante de UTC |
| Longitud de los textos | La API limita reseñas y textos a 2000 caracteres (RF-7) | Respuesta del usuario; protege la base de cuerpos enormes |
| Reglas compartidas | `normalizeTitle`, `TITLE_MAX` y `TEXT_MAX` pasan a `contracts` (RF-7b) | Respuesta del usuario: una sola fuente para la API y la web |
| Orden de `GET /games` | Alfabético por título normalizado (RF-14) | Respuesta del usuario |
| Paginación | En otra spec | Respuesta del usuario |
| Base de datos de desarrollo | MongoDB local en Docker (`mongo:8`), replica set de un nodo; Atlas queda como alternativa (RF-4) | Decisión del usuario del 2026-11-28, tras problemas al conectar con Atlas. El replica set es necesario para las transacciones; no cambia el código, solo `MONGODB_URI` |
| Scripts | `npm run dev:api` aparte; `npm run dev` sigue arrancando solo la web (RF-2) | Arrancar las dos a la vez es de la 010 |
| Campos desconocidos | Se ignoran (RF-11) | Igual que el mock con las preferencias y los marcapáginas |
| Cuerpo demasiado grande | 413 con el código `invalid` (RF-10) | 413 es el estado HTTP estándar; no hace falta un código nuevo |
| `userId` de `Game` | Se guarda en la base, pero no se expone ni se añade a `contracts` en esta feature | El tipo `Game` no cambia para el frontend; se revisará con la autenticación (011) |

Preguntas abiertas: ninguna.

**Cambios en los documentos base** (aplicados al aprobar la spec):
- `data-model.md`: cada `Game` pertenece a un usuario (`userId` interno, en la base de datos). Los campos de persistencia (`normalizedTitle`, `deletedAt` y la marca de eliminado con su juego) no forman parte de `contracts`. `normalizeTitle`, `TITLE_MAX` y `TEXT_MAX` viven en `contracts`, y la API aplica también el límite de los textos y las fechas no futuras.
- Los errores ganan el código `internal`.
- `architecture.md` recoge la API en marcha.
