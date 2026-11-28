# Game Journal

> Tu diario personal de los mundos que has jugado.

Game Journal es un diario personal de videojuegos con estética _cozy scrapbook_: registra tus experiencias, guarda recuerdos, valora tus juegos y, más adelante, descubre nuevos títulos según tus gustos.

## Estado

Fase 3 — Backend Integration. El frontend (features 001 a 008: el diario como libro, la Colección, la ficha de cada juego, el índice con marcapáginas y el selector de idioma) funciona con **datos mock** y guarda lo que escribes en el navegador (`localStorage`, ver [ADR-002](specs/decisions/ADR-002-local-persistence-in-mock.md)).

La feature [`009-backend-foundation`](specs/features/009-backend-foundation/spec.md) añade la API (`apps/api`, Express + MongoDB, ver [ADR-003](specs/decisions/ADR-003-backend-architecture.md)). La web todavía no la usa: se conecta en la feature 010. Aún no hay autenticación: la API actúa para un único usuario por defecto.

## Requisitos

- Node.js ≥ 22.12
- npm ≥ 10
- Para la API: [Docker Desktop](https://www.docker.com/products/docker-desktop/) (MongoDB local de desarrollo) o, como alternativa, un cluster de [MongoDB Atlas](https://cloud.mongodb.com)

## Puesta en marcha

```bash
npm install
npm run dev        # web en http://localhost:5173
```

### API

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

   Para usar MongoDB Atlas, `.env.example` explica los pasos. `.env` no se sube a Git.

2. Carga los datos de ejemplo (solo en desarrollo; borra y vuelve a crear los datos del usuario por defecto):

   ```bash
   npm run seed -w @game-journal/api
   ```

3. Arranca la API:

   ```bash
   npm run dev:api    # http://localhost:3000/api/v1
   ```

   `GET /api/v1/health` responde `{ "status": "ok" }`. Los endpoints (`/users/me`, `/games`, `/entries`, `/bookmarks`) están descritos en la [spec 009](specs/features/009-backend-foundation/spec.md).

## Scripts (desde la raíz)

| Comando                             | Qué hace                                             |
| ----------------------------------- | ---------------------------------------------------- |
| `npm run dev`                       | Servidor de desarrollo de `apps/web`                 |
| `npm run dev:api`                   | API en modo desarrollo (`apps/api`, necesita `.env`) |
| `npm run seed -w @game-journal/api` | Carga los datos de ejemplo en la base de desarrollo  |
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
      services/        interfaces de acceso a datos + implementación mock
  api/                 Express 5 + TypeScript + Mongoose (por capas, ADR-003)
    src/
      config/          variables de entorno validadas y conexión a MongoDB
      middlewares/     usuario actual, validación, errores
      models/          modelos de Mongoose e índices
      services/        reglas de negocio (sin Express)
      controllers/     petición → servicio → respuesta
      routes/          endpoints bajo /api/v1
      scripts/         semilla de datos de ejemplo
packages/
  contracts/           tipos de dominio, esquemas de Zod y reglas compartidas
specs/                 documentación Spec Driven Development
```

## Documentación (SDD)

- [Constitución](specs/constitution.md): reglas permanentes de desarrollo
- [PRD](specs/product/prd.md): visión, alcance y roadmap
- [Arquitectura](specs/architecture/architecture.md) y [modelo de datos](specs/architecture/data-model.md)
- ADR: [001 Frontend-first](specs/decisions/ADR-001-frontend-first.md), [002 Persistencia local en el mock](specs/decisions/ADR-002-local-persistence-in-mock.md), [003 Arquitectura del backend](specs/decisions/ADR-003-backend-architecture.md)
- Features: [`specs/features/`](specs/features/), cada una con `spec.md`, `plan.md` y `tasks.md`

Flujo de trabajo: Specify → Clarify → Plan → Tasks → Implement → Verify. No se implementa nada sin una spec aprobada.

## Datos mock y servicios

Los componentes nunca importan datos mock: consumen interfaces de `src/services/` (`GameService`, `JournalService`, `UserService`). En la feature 010 se sustituirá la implementación mock por servicios HTTP contra `apps/api` sin tocar las pantallas. Mientras tanto, el mock guarda en `localStorage` lo que creas y editas (solo `services/mock` lo toca), y en Perfil puedes volver a los datos de ejemplo.
