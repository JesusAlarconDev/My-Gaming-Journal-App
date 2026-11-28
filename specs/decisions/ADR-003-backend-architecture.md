# ADR-003 — Arquitectura del backend

- **Estado:** Aprobada
- **Fecha:** 2026-11-27
- **Revisada:** 2026-11-28: en desarrollo, MongoDB local en Docker en lugar de Atlas (§1, §7 y §9)
- **Sustituye a:** la estructura de `apps/api` descrita en `architecture.md` §2 (`src/{config,modules,middleware,shared}`)

## Contexto

Las Fases 1 y 2 (features 001 a 008) construyeron el frontend sobre una interfaz de servicios con un mock que guarda en `localStorage` (ADR-001, ADR-002). La Fase 3 empieza con la feature 009: una API real con persistencia en MongoDB. Antes de especificarla hay que fijar cómo se construye el backend, porque estas decisiones afectan a todas las features de la fase (autenticación, proveedor de juegos y capturas).

Requisitos que el backend hereda del mock y de los ADR anteriores:

- Las reglas de negocio que hoy cumple el servicio mock: una entrada por juego, títulos de juego únicos (sin distinguir mayúsculas, acentos ni espacios), fechas válidas, como mucho 8 marcapáginas y uno por entrada, eliminar un juego junto con su entrada y su marcapáginas como una sola operación, y restaurar lo eliminado.
- Los códigos de error de `ServiceError` (`invalid`, `not_found`, `duplicate_entry`, `duplicate_game`, `duplicate_bookmark`, `bookmark_limit`): la API responde con los mismos para que las vistas no cambien (ADR-001).
- Los tipos de `packages/contracts`, compartidos por el frontend y la API.

## Decisión

### 1. Stack y ejecución

- **Node.js 22, Express 5, TypeScript estricto y Mongoose** sobre **MongoDB**. En desarrollo, un MongoDB local en Docker, arrancado como replica set de un nodo (imagen `mongo:8`). MongoDB Atlas sigue siendo válido: solo cambia `MONGODB_URI`. La base de producción se decidirá al desplegar. Express 5 pasa al manejador de errores los errores de las funciones `async` sin envolverlas.
- **ESM** (`"type": "module"`), como el resto del monorepo. Workspace `apps/api`, paquete `@game-journal/api`.
- **Desarrollo con `tsx`** (ejecuta TypeScript sin compilar, en modo `watch`). Los tipos se comprueban con `tsc --noEmit` y los tests corren con Vitest.
- Las variables de entorno se cargan con `--env-file` de Node, sin `dotenv`.
- **Build de producción: pendiente** hasta que haya despliegue. `contracts` se consume como código fuente `.ts`, así que la API compilada con `tsc` no podría importarlo tal cual. Las opciones son ejecutar producción con `tsx`, empaquetar la API (`tsup`/esbuild) o compilar `contracts`.

### 2. Estructura: monolito por capas

Una sola aplicación de Express con una sola base de datos (Modular Monolith, constitución §1), organizada **por capas**. Cada dominio (`games`, `entries`, `bookmarks`, `users`) tiene un archivo en cada capa:

```
apps/api/
├─ src/
│  ├─ config/        env.ts (variables validadas), database.ts (conexión a MongoDB)
│  ├─ middlewares/   currentUser.ts, validate.ts, errorHandler.ts
│  ├─ errors/        ApiError.ts
│  ├─ models/        Game.model.ts, JournalEntry.model.ts, Bookmark.model.ts, User.model.ts
│  ├─ services/      games.service.ts, entries.service.ts, bookmarks.service.ts, users.service.ts
│  ├─ controllers/   games.controller.ts, entries.controller.ts, …
│  ├─ routes/        games.routes.ts, … e index.ts (monta todo bajo /api/v1)
│  ├─ scripts/       seed.ts
│  ├─ app.ts         crea y configura la app (los tests la usan sin abrir un puerto)
│  └─ server.ts      conecta con MongoDB y escucha
├─ .env.example
└─ package.json
```

Reglas entre capas (siguiendo la arquitectura de tres capas de *Node.js Best Practices*):

| Capa | Hace | Puede usar | No conoce |
|---|---|---|---|
| `routes/` | Asocia método y ruta con validación y controlador | `middlewares/`, `controllers/` | MongoDB |
| `controllers/` | Lee la petición validada, llama al servicio y responde con el estado HTTP | `services/` | Mongoose |
| `services/` | Reglas de negocio; lanza `ApiError` con un código | `models/`, `errors/` | `req`, `res` ni Express |
| `models/` | Esquemas de Mongoose, índices y transformación a JSON | — | Express |

Las piezas de features posteriores se crean cuando llega su feature, con sus dependencias: `middlewares/auth.ts` en la autenticación y `config/` del almacenamiento de imágenes en la subida de capturas.

### 3. Validación en tres niveles

1. **Forma de la petición: Zod.** Los esquemas viven en `packages/contracts` y los tipos se obtienen de ellos (`z.infer`), así que los nombres de los tipos no cambian para el frontend. El middleware `validate` comprueba `body` y `params` antes del controlador. También se valida con Zod la configuración (`config/env.ts`): sin una variable obligatoria, la API no arranca.
2. **Reglas de negocio: `services/`.** Las que necesitan consultar la base de datos: si el juego existe, si ya tiene entrada, el límite de marcapáginas.
3. **Integridad: índices de MongoDB.** Última defensa ante escrituras simultáneas: entrada única por (`userId`, `gameId`), título normalizado único por usuario y marcapáginas único por entrada.

Alternativas consideradas:
- **Valibot:** bundle menor, pero con menos comunidad.
- **express-validator y Joi:** no generan tipos ni se comparten con el frontend, así que las reglas quedarían duplicadas.
- **TypeBox + Ajv:** JSON Schema estándar, pero más verboso para reglas cruzadas como `completedAt ≥ startedAt`.
- **Solo Mongoose:** valida tarde y no cubre las reglas de negocio.

### 4. Diseño de la API

- **REST con JSON, versionada bajo `/api/v1`.** `GET /api/v1/health` responde si la API está viva.
- Las respuestas correctas devuelven el recurso o la lista **sin envoltorio**, igual que los servicios actuales:
  - `201` al crear
  - `200` al leer, actualizar o restaurar, y también en `POST /games` cuando el título ya existe y se devuelve ese juego
  - `204` al eliminar
- **Identificadores:** `ObjectId` de MongoDB, expuestos como `id` (texto) en el JSON, sin `_id` ni `__v`. Las fechas viajan como texto ISO. En `contracts` siguen siendo `string`.
- Los endpoints concretos se definen en la spec 009.

### 5. Errores

Formato único para cualquier error, basado en las *Microsoft REST API Guidelines*:

```json
{ "error": { "code": "duplicate_entry", "message": "…", "details": [{ "field": "gameId", "message": "…" }] } }
```

`details` solo aparece en los errores de validación. Los servicios lanzan `ApiError(code, message)` y un único middleware, `errorHandler`, al final de `app.ts`, construye la respuesta:

| Código | HTTP | Cuándo |
|---|---|---|
| `invalid` | 400 | Falla la validación de Zod, el JSON está mal formado o los datos rompen el modelo |
| `not_found` | 404 | El recurso no existe, está eliminado o el id no es un `ObjectId` válido; también una ruta desconocida |
| `duplicate_entry`, `duplicate_game`, `duplicate_bookmark` | 409 | Conflicto con un recurso existente |
| `bookmark_limit` | 409 | Ya hay 8 marcapáginas |
| `internal` | 500 | Error inesperado. Se registra en el servidor y la respuesta no lleva la traza ni detalles internos |

Un id mal formado responde `not_found` y no `invalid`, para mantener la regla del servicio actual: "un id desconocido es `not_found`". El código `internal` es nuevo: el frontend lo tratará como un error genérico.

### 6. Borrado lógico y restaurar

- Eliminar una entrada o un juego pone `deletedAt`. Las consultas ignoran los documentos eliminados y `POST /…/:id/restore` los devuelve tal cual: mismo `id` y misma `loggedAt`.
- **Restaurar se refiere siempre al elemento eliminado** ("Deshacer"). "Restaurar los datos de ejemplo" (`SandboxService`) es solo del mock: la API no lo ofrece.
- **La interfaz ofrece "Deshacer" 10 s**, como ahora. El servidor admite restaurar mientras el documento exista, porque el aviso pausa su cuenta atrás con el foco o el puntero encima y puede durar más de 10 s.
- **Borrado definitivo a la semana**, con un índice TTL de MongoDB sobre `deletedAt`.
- Los índices únicos son **parciales**: solo cubren los documentos no eliminados. Así se puede crear un juego con el título de uno eliminado; restaurar después el eliminado responde `duplicate_game`, como hoy. El filtro exacto se fija en el plan.
- Los marcapáginas no tienen borrado lógico: se borran del todo, y deshacer la eliminación de su entrada no los devuelve (como en la 007).

### 7. Transacciones

Eliminar un juego (juego + entrada + marcapáginas) y eliminar una entrada (entrada + marcapáginas) se hacen en **una transacción de MongoDB**. Las transacciones necesitan un replica set: el MongoDB local se arranca como replica set de un nodo (`--replSet rs0`), Atlas lo tiene incluso en el nivel gratuito (M0), y los tests usan `MongoMemoryReplSet`. Un MongoDB *standalone* no sirve.

### 8. Usuario y datos de ejemplo

- **Hasta la autenticación** hay un usuario fijo: el middleware `currentUser` pone su id en `req.userId`, y todas las consultas filtran por él. La autenticación sustituirá ese middleware por el suyo, sin tocar servicios ni modelos.
- **Semilla** (`scripts/seed.ts`): crea el usuario fijo y los datos de ejemplo del mock. Se ejecuta **a mano** y solo contra la base de desarrollo. **Producción empieza vacía**: al terminar la Fase 3 los datos de ejemplo no forman parte de la app en producción, y el mock con sus datos queda para los tests.

### 9. Configuración y seguridad básica

- **Variables:** `NODE_ENV`, `PORT` (3000 por defecto), `MONGODB_URI` y `CORS_ORIGIN` (`http://localhost:5173` en desarrollo). `.env.example` las documenta con valores de ejemplo: la URI del MongoDB local (`mongodb://localhost:27017/game-journal?replicaSet=rs0&directConnection=true`), los comandos de Docker para crearlo y, como alternativa, los pasos de Atlas (cluster M0, usuario de la base de datos e IP en *Network Access*). El `.env` real no se sube a Git.
- **Seguridad:**
  - `helmet` (cabeceras seguras; quita `X-Powered-By`)
  - `cors` limitado a `CORS_ORIGIN`
  - límite de tamaño en `express.json`
  - sin trazas en las respuestas
  - Zod rechaza objetos donde se espera texto, lo que evita la inyección de operadores de MongoDB
- El límite de peticiones (rate limiting) llega con la autenticación.

### 10. Tests

Vitest + `supertest` contra `app.ts`, sobre `mongodb-memory-server` (`MongoMemoryReplSet`). Los tests **nunca** usan Atlas. Se prueban los servicios (reglas de negocio) y los endpoints (códigos HTTP y formato de error).

## Consecuencias

- (+) Las reglas de negocio quedan en `services/`, sin depender de Express, y se prueban sin levantar el servidor.
- (+) Un solo esquema de Zod valida en la API y da los tipos al frontend, así que la API y el frontend no se pueden desalinear sin que falle la compilación.
- (+) Los mismos códigos de error que el mock: conectar el frontend no obliga a cambiar cómo las vistas tratan los errores.
- (−) `contracts` gana la dependencia `zod`. El frontend solo importa tipos, que no ocupan espacio en el bundle, mientras no use los esquemas.
- (−) El build de producción queda pendiente (§1).
- (−) Los documentos eliminados ocupan espacio durante una semana.
- (−) Los datos de `localStorage` no se migran a la API (ADR-002).

## Fuera de esta decisión

- Autenticación, proveedor de juegos y almacenamiento de imágenes: cada uno en su feature, con su propio ADR si cambia la arquitectura.
- Conectar el frontend a la API (servicios HTTP, proxy de Vite, `SandboxService`, arrancar web y API a la vez): feature 010.
- Despliegue, logging estructurado y documentación OpenAPI.
