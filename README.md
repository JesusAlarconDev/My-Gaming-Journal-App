# Game Journal

> Tu diario personal de los mundos que has jugado.

Game Journal es un diario personal de videojuegos con estética _cozy scrapbook_: registra tus experiencias, guarda recuerdos, valora tus juegos y, más adelante, descubre nuevos títulos según tus gustos.

## Estado

Fase 3 — Backend Integration, completa (MVP). El frontend (features 001 a 008: el diario como libro, la Colección, la ficha de cada juego, el índice con marcapáginas y el selector de idioma) guarda sus datos en **MongoDB a través de la API** (`apps/api`, Express + MongoDB, feature [`009-backend-foundation`](specs/features/009-backend-foundation/spec.md), ver [ADR-003](specs/decisions/ADR-003-backend-architecture.md)). La feature [`010-connect-web-api`](specs/features/010-connect-web-api/spec.md) conectó la web con la API. La feature [`011-authentication`](specs/features/011-authentication/spec.md) añadió cuentas con email y contraseña (ver [ADR-004](specs/decisions/ADR-004-authentication.md)): cada jugador ve solo sus datos. La feature [`012-game-catalog`](specs/features/012-game-catalog/spec.md) añadió el catálogo de juegos de [IGDB](https://www.igdb.com) (ver [ADR-005](specs/decisions/ADR-005-game-catalog-provider.md)): se buscan juegos, se añaden a la colección y se escribe sobre ellos. La feature [`013-entry-captures`](specs/features/013-entry-captures/spec.md) permite subir hasta 3 capturas a cada entrada, guardadas en [Cloudinary](https://cloudinary.com) con direcciones firmadas (ver [ADR-006](specs/decisions/ADR-006-entry-captures-storage.md)).

## Requisitos

- Node.js ≥ 22.12
- npm ≥ 10
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (MongoDB local de desarrollo) o, como alternativa, un cluster de [MongoDB Atlas](https://cloud.mongodb.com)
- Una cuenta de [Twitch](https://dev.twitch.tv/console) con la verificación en dos pasos, para las claves de IGDB (gratis para uso no comercial)
- Una cuenta de [Cloudinary](https://cloudinary.com) (plan gratuito), para las capturas

## Puesta en marcha

La web necesita la API, y la API necesita MongoDB. Los pasos 1 y 2 se hacen solo la primera vez (o cuando quieras vaciar la cuenta de demostración):

```bash
npm install
```

### 1. MongoDB y `.env` de la API

La API necesita un MongoDB que sea **replica set** (usa transacciones). En desarrollo, uno local en Docker:

1. Con Docker Desktop abierto, crea el contenedor e inicia el replica set (solo la primera vez):

   ```bash
   docker run -d --name game-journal-mongo -p 27017:27017 -v game-journal-mongo-data:/data/db mongo:8 --replSet rs0 --bind_ip_all
   docker exec game-journal-mongo mongosh --quiet --eval "rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: 'localhost:27017' }] })"
   ```

   Después basta con `docker start game-journal-mongo` y `docker stop game-journal-mongo`.

   Copia `apps/api/.env.example` a `apps/api/.env` y rellena `MONGODB_URI` con la URI de este MongoDB local:

   ```
   MONGODB_URI=mongodb://localhost:27017/game-journal?replicaSet=rs0&directConnection=true
   ```

   Rellena también `JWT_SECRET`, el secreto con el que la API firma las sesiones (al menos 32 caracteres). Genera uno propio:

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   ```

   Rellena también `IGDB_CLIENT_ID` e `IGDB_CLIENT_SECRET`, las claves del catálogo: en la [consola de desarrolladores de Twitch](https://dev.twitch.tv/console), registra una aplicación (nombre libre, URL de redirección `http://localhost`, tipo de cliente _Confidential_), copia el _Client ID_ y genera un _Client Secret_. Sin ellas la API no arranca.

   Rellena también `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET`, donde se guardan las capturas: están en la consola de Cloudinary, en _Settings > API Keys_. En _Settings > Security_, activa _Strict transformations_, para que nadie pueda pedir otros tamaños que los que firma la app. Sin las tres claves la API no arranca.

   Para usar MongoDB Atlas, `.env.example` explica los pasos. `.env` no se sube a Git. Las claves van **solo** en `.env`: `.env.example` sí se sube.

### 2. Cuenta de demostración

Opcional y solo en desarrollo (se niega a ejecutarse en producción):

```bash
npm run seed -w @game-journal/api
```

Crea, o restablece, una **cuenta de demostración vacía**: **borra** sus juegos, entradas y marcapáginas, le devuelve esta contraseña y cierra sus sesiones (conserva su idioma). Los juegos se añaden buscándolos en la Colección:

| Email              | Contraseña              |
| ------------------ | ----------------------- |
| `demo@example.com` | `Diario-de-juegos-2026` |

También borra los usuarios de antes de la autenticación (feature 011), que no tienen email, y sus datos: tras actualizar a la 011, vuelve a ejecutarla. Las cuentas que crees desde la app empiezan vacías.

### 3. La API y la web, cada una en su terminal

Con Docker Desktop abierto y el contenedor en marcha (`docker start game-journal-mongo`):

```bash
npm run dev:api    # terminal 1: API en http://localhost:3000/api/v1
npm run dev        # terminal 2: web en http://localhost:5173
```

Abre http://localhost:5173 e inicia sesión con la cuenta de demostración (o crea una). La web llama a la API en su propio origen (`/api/v1`) y Vite reenvía esas peticiones a `localhost:3000`, así que no hace falta CORS. Si la API no está en marcha, la app muestra "No se puede conectar con el servidor".

`GET /api/v1/health` responde `{ "status": "ok" }`. Los endpoints (`/users/me`, `/games`, `/entries`, `/bookmarks`) están descritos en la [spec 009](specs/features/009-backend-foundation/spec.md), los del catálogo (`/catalog`) en la [spec 012](specs/features/012-game-catalog/spec.md) y los de las capturas (`/captures`) en el [plan 013](specs/features/013-entry-captures/plan.md).

## Scripts (desde la raíz)

| Comando                             | Qué hace                                             |
| ----------------------------------- | ---------------------------------------------------- |
| `npm run dev`                       | Web en desarrollo (`apps/web`; necesita la API)      |
| `npm run dev:api`                   | API en modo desarrollo (`apps/api`, necesita `.env`) |
| `npm run seed -w @game-journal/api` | Crea o vacía la cuenta de demostración               |
| `npm run build`                     | Typecheck + build de producción de `apps/web`        |
| `npm run typecheck`                 | Comprobación de tipos de todos los workspaces        |
| `npm run lint`                      | ESLint (incluye `jsx-a11y`)                          |
| `npm test`                          | Tests de todos los workspaces (Vitest)               |
| `npm run format`                    | Prettier                                             |

## Estructura

```
apps/
  web/                 React + TypeScript + Vite + Tailwind
    src/
      app/             router, layout y navegación
      components/      Design System y componentes compartidos
      features/        dashboard, journal, collection, profile
      hooks/           hooks compartidos
      lib/             utilidades puras (formato, lógica, i18n)
      services/        interfaces de acceso a datos: HTTP (la API) y mock (solo tests)
  api/                 Express 5 + TypeScript + Mongoose (por capas, ADR-003)
    src/
      config/          variables de entorno validadas y conexión a MongoDB
      middlewares/     usuario actual, validación, errores
      models/          modelos de Mongoose e índices
      services/        reglas de negocio (sin Express)
      controllers/     petición → servicio → respuesta
      routes/          endpoints bajo /api/v1
      scripts/         semilla de la cuenta de demostración y sondeos de IGDB y Cloudinary
      contract/        test de contrato: los servicios HTTP de la web contra la API
packages/
  contracts/           tipos de dominio, esquemas de Zod y reglas compartidas
specs/                 documentación Spec Driven Development
```

## Documentación (SDD)

- [Constitución](specs/constitution.md): reglas permanentes de desarrollo
- [PRD](specs/product/prd.md): visión, alcance y roadmap
- [Arquitectura](specs/architecture/architecture.md) y [modelo de datos](specs/architecture/data-model.md)
- ADR: [001 Frontend-first](specs/decisions/ADR-001-frontend-first.md), [002 Persistencia local en el mock](specs/decisions/ADR-002-local-persistence-in-mock.md), [003 Arquitectura del backend](specs/decisions/ADR-003-backend-architecture.md), [004 Autenticación](specs/decisions/ADR-004-authentication.md), [005 Catálogo de juegos](specs/decisions/ADR-005-game-catalog-provider.md), [006 Capturas de las entradas](specs/decisions/ADR-006-entry-captures-storage.md)
- Features: [`specs/features/`](specs/features/), cada una con `spec.md`, `plan.md` y `tasks.md`

Flujo de trabajo: Specify → Clarify → Plan → Tasks → Implement → Verify. No se implementa nada sin una spec aprobada.

## Servicios: la API y el mock

Las pantallas nunca hablan directamente con la API ni con datos de ejemplo: consumen interfaces de `src/services/` (`AuthService`, `CatalogService`, `GameService`, `JournalService`, `CaptureService`, `BookmarkService`, `UserService`). La app usa la implementación HTTP (`services/http`), que llama a `apps/api`. La implementación mock (`services/mock`) queda **solo para los tests**, que nunca usan la red. Un test de contrato (`apps/api/src/contract/`) ejecuta los servicios HTTP de la web contra la API real, sobre una base en memoria, para comprobar que encajan.
