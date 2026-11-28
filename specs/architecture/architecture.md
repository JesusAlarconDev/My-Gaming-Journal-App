# Arquitectura — Game Journal

## 1. Resumen

Monorepo MERN con **Modular Monolith**. En la fase 1 solo existe el frontend; el backend se incorpora en la fase 3.

| Capa | Tecnología | Estado |
|---|---|---|
| Frontend | React + TypeScript + Vite | Fase 1 |
| Estilos | Tailwind CSS | Fase 1 |
| Backend | Node.js + Express + TypeScript | Fase 3 |
| Base de datos | MongoDB + Mongoose | Fase 3 |
| Contratos | `packages/contracts` (tipos + validación compartidos) | Fase 1 (tipos), 3 (validación) |

## 2. Estructura del repositorio

```
game-journal/
├─ apps/
│  ├─ web/                  # React + Vite (se crea en 001)
│  │  └─ src/
│  │     ├─ app/            # bootstrap, router, providers, layout raíz
│  │     ├─ components/     # Design System y componentes compartidos
│  │     ├─ features/       # dashboard/, journal/, collection/, profile/
│  │     ├─ hooks/
│  │     ├─ lib/            # utilidades puras
│  │     ├─ services/       # interfaz + implementación mock (luego HTTP)
│  │     └─ types/
│  └─ api/                  # Express (se crea en fase 3)
│     └─ src/{config,middlewares,errors,models,services,controllers,routes}/  # por capas (ADR-003)
├─ packages/
│  └─ contracts/            # tipos de dominio compartidos (se crea en 001)
├─ specs/                   # documentación SDD
├─ README.md
└─ package.json             # npm workspaces
```

`apps/api` **no se crea** hasta la fase 3.

## 3. Decisiones técnicas relevantes

1. **npm workspaces** (sin Turborepo/Nx/pnpm): suficiente para 2 apps + 1 paquete; npm ya está instalado.
2. **`packages/contracts` desde el inicio**: los tipos de dominio (`Game`, `JournalEntry`, `User`…) viven aquí, de modo que el backend los reutilice sin reescribir pantallas. En la fase 1 contiene solo tipos TypeScript; la validación (p. ej. Zod) se añade en la fase 3 cuando exista un borde de red que validar.
3. **Capa de servicios con interfaz**: `services/` expone interfaces (`GameService`, `JournalService`…) y una implementación mock. Los componentes/hooks solo conocen la interfaz; sustituir mock por HTTP no toca las pantallas (ADR-001).
4. **React Router** para rutas (`/`, `/journal`, `/collection`, `/collection/:gameId` —ficha del juego, feature 006—, `/profile`).
5. **Estado**: estado local + hooks sobre servicios. Sin Redux/Zustand hasta que haya una necesidad demostrada. Para cache de servidor en fase 3 se evaluará TanStack Query.
6. **Tailwind con design tokens** (colores, tipografías, sombras) definidos en la configuración; los componentes del Design System consumen tokens, no valores sueltos.
7. **Testing**: Vitest + Testing Library; ESLint + Prettier.
8. **Escritura y persistencia en el mock** (feature 003, ADR-002): `JournalService` y `GameService` también crean y actualizan (`createEntry`, `updateEntry`, `createGame`), siempre como `Promise` y con la misma forma que tendrá la API. El mock guarda una instantánea (`entries` + juegos propios) en `localStorage`, y **solo `services/mock` lo toca**; si no está disponible, sigue en memoria. Un `SandboxService` existe **solo en el mock** (`getStatus`, `resetSampleData`) para avisar de que los cambios no se conservan y para restaurar los datos de ejemplo; la API real no lo tendrá. La feature 005 añade a los servicios **eliminar y deshacer**: `JournalService.deleteEntry` / `restoreEntry` y `GameService.deleteGame` / `restoreGame` (restaurar por `id`: el servicio guarda lo eliminado, en el mock en una papelera en memoria; con backend será un borrado lógico con un endpoint de restaurar). Eliminar un juego elimina también su entrada, como una sola operación del servicio. La instantánea guardada gana el campo opcional `removedGameIds` sin cambiar de versión (ADR-002). La feature 007 añade un `BookmarkService` para los marcapáginas del libro: `listBookmarks`, `addBookmark`, `updateBookmark` y `removeBookmark` (por `entryId`; errores `duplicate_bookmark` y `bookmark_limit`, con el máximo `BOOKMARK_LIMIT` en `contracts`). En el mock se guardan en el campo opcional `bookmarks` de la instantánea, también sin cambiar de versión; eliminar una entrada o su juego quita su marcapáginas en la misma escritura, y `resetSampleData` los borra. La feature 008 añade a `UserService` la preferencia de idioma del usuario (`User.preferences.locale`); el mock también la guarda, y `resetSampleData` la **conserva**.

9. **API (feature 009, ADR-003)**: `apps/api` ofrece en `/api/v1` las mismas operaciones que la interfaz de servicios, con las mismas reglas y los mismos códigos de error, más `internal` (500). Responde siempre con `{ error: { code, message, details? } }` cuando algo falla. Mientras no haya autenticación, la API crea al arrancar un usuario por defecto, y la semilla de desarrollo (`npm run seed -w @game-journal/api`) carga los datos de ejemplo del mock. El frontend sigue usando el mock hasta la 010, que lo conecta por el proxy de Vite (`/api` → `http://localhost:3000`) y quita CORS de la API: con un solo origen no hace falta, y sin él el navegador bloquea otros orígenes. Si en el despliegue la web y la API quedan en dominios distintos, se vuelve a añadir.

## 4. Flujo de datos (fases 1 y 2)

```
Componente (feature) → hook → Service (interfaz) → servicio mock (createMockServices) → mock data (TS) + localStorage
```

Fase 3: la implementación mock se reemplaza por una HTTP → API Express → MongoDB. La capa superior no cambia: solo el objeto `services` que exporta `services/index.ts` (ADR-001).

La Fase 3 se entrega en este orden (ver PRD §7), cada feature con su spec aprobada:

1. **009 Base del backend:** `apps/api` (Express 5 + TypeScript + Mongoose), MongoDB (en desarrollo, local en Docker como replica set; Atlas como alternativa), validación con Zod en `contracts`, endpoints con su validación y semilla de desarrollo, con un usuario fijo. Su arquitectura está en ADR-003.
2. **010 Conectar el frontend:** servicios HTTP en el frontend (el mock queda solo para los tests), proxy de Vite, sin `SandboxService` en la app y sin CORS en la API. La web y la API se arrancan con dos comandos (`npm run dev` y `npm run dev:api`). Cierra el ADR-001.
3. **011 Autenticación:** registro, inicio de sesión y `userId` real.
4. **012 Proveedor externo de juegos:** a través de la API, para no exponer claves en el navegador. Aquí se refinan los campos de `Game` y el contenido de la Colección (ver `data-model.md`, "Pendiente de confirmar").
5. **013 Subida de capturas:** subida y almacenamiento de las imágenes de cada entrada.

## 5. Dependencias iniciales (solo las necesarias para 001)

`react`, `react-dom`, `react-router-dom`, `tailwindcss`, `vite`, `typescript`, `vitest`, `@testing-library/react`, `eslint`, `prettier`. Nada de backend, auth ni librerías de UI/animación hasta que se justifiquen.

Dependencias de la API (feature 009, justificadas en su plan): `express` 5, `mongoose`, `helmet`, `cors` y `zod` (también en `contracts`); en desarrollo, `tsx`, `supertest` y `mongodb-memory-server`. Las variables de entorno las carga Node (`--env-file-if-exists`), sin `dotenv`.

## 6. Decisiones pendientes

| # | Tema | Propuesta | Cuándo decidir |
|---|---|---|---|
| 1 | Tipografías (editorial + moderna + manuscrita) | **Delegado al agente:** Fraunces (editorial), DM Sans (UI), Caveat (manuscrita, solo acentos), vía `@fontsource` (sin CDN) | Plan 001 |
| 2 | Idioma de la UI | **Decidido:** español e inglés. Textos centralizados; el selector llega en la feature 008, en el perfil, con el idioma del navegador como valor inicial (inglés si no es `es` ni `en`) | — |
| 3 | Imágenes mock (portadas) | **Delegado al agente:** placeholders locales (SVG/gradiente), sin hotlinking | Plan 001 |
| 4 | Proveedor de datos de juegos | Evaluar IGDB, RAWG, etc., consumidos desde la API | Feature 012 |
| 5 | Librería de iconos | **Decidido:** `lucide-react` | — |
| 6 | Validación en contracts | **Decidido (ADR-003):** Zod; esquemas compartidos por la API y el frontend, de los que se obtienen los tipos | — |
| 7 | Caché de datos del servidor en el frontend | **Decidido (spec 010):** se mantiene `useAsync`; TanStack Query solo si aparece una necesidad real | — |
| 8 | Qué pasa con `SandboxService` y el aviso de "los cambios no se conservan" | **Decidido (spec 010):** desaparecen de la app; el mock queda solo para los tests y los datos de ejemplo se cargan con la semilla de la API | — |
| 9 | Método de autenticación | Sesión con cookie, JWT u OAuth | Feature 011 |
| 10 | Almacenamiento de imágenes | Disco local, almacenamiento en la nube (S3 o similar) o GridFS | Feature 013 |
| 11 | Build de producción de la API | Ejecutar con `tsx`, empaquetar con `tsup`/esbuild o compilar `contracts` (ADR-003 §1) | Al desplegar |

## 7. Riesgos

- **Estética vs. usabilidad/accesibilidad**: texturas, rotaciones y manuscrita pueden dañar contraste y legibilidad. Mitigación: tokens con contraste AA verificado, manuscrita solo en acentos.
- **Derivar el modelo mock del modelo real**: mock con forma distinta a la futura API obliga a reescribir. Mitigación: mock tipado con `contracts`.
- **Sobreingeniería de contracts/monorepo**: mantener `contracts` solo con tipos en fase 1.
- **Dependencia de datos externos**: licencias/límites de APIs de videojuegos. Se difiere la decisión.
- **Rendimiento de efectos visuales** en móvil (sombras, texturas). Mitigación: texturas ligeras (CSS/SVG), probar en móvil.
- **Autenticación tardía**: el modelo ya incluye `userId` en las entradas; el mock usará un usuario fijo.
