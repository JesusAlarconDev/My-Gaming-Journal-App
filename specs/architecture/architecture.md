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
│  │     ├─ services/       # interfaz + implementación HTTP (la app) y mock (solo tests)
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
5. **Estado**: estado local + hooks sobre servicios. Sin Redux/Zustand hasta que haya una necesidad demostrada. Con la API (010) se mantiene `useAsync` para cargar datos; TanStack Query solo si aparece una necesidad real (§6 #7).
6. **Tailwind con design tokens** (colores, tipografías, sombras) definidos en la configuración; los componentes del Design System consumen tokens, no valores sueltos.
7. **Testing**: Vitest + Testing Library; ESLint + Prettier.
8. **Escritura y persistencia en el mock** (feature 003, ADR-002): `JournalService` y `GameService` también crean y actualizan (`createEntry`, `updateEntry`, `createGame`), siempre como `Promise` y con la misma forma que tendrá la API. El mock guarda una instantánea (`entries` + juegos propios) en `localStorage`, y **solo `services/mock` lo toca**; si no está disponible, sigue en memoria. Un `SandboxService` existe **solo en el mock** (`getStatus`, `resetSampleData`) para avisar de que los cambios no se conservan y para restaurar los datos de ejemplo; la API real no lo tendrá. La feature 005 añade a los servicios **eliminar y deshacer**: `JournalService.deleteEntry` / `restoreEntry` y `GameService.deleteGame` / `restoreGame` (restaurar por `id`: el servicio guarda lo eliminado, en el mock en una papelera en memoria; con backend será un borrado lógico con un endpoint de restaurar). Eliminar un juego elimina también su entrada, como una sola operación del servicio. La instantánea guardada gana el campo opcional `removedGameIds` sin cambiar de versión (ADR-002). La feature 007 añade un `BookmarkService` para los marcapáginas del libro: `listBookmarks`, `addBookmark`, `updateBookmark` y `removeBookmark` (por `entryId`; errores `duplicate_bookmark` y `bookmark_limit`, con el máximo `BOOKMARK_LIMIT` en `contracts`). En el mock se guardan en el campo opcional `bookmarks` de la instantánea, también sin cambiar de versión; eliminar una entrada o su juego quita su marcapáginas en la misma escritura, y `resetSampleData` los borra. La feature 008 añade a `UserService` la preferencia de idioma del usuario (`User.preferences.locale`); el mock también la guarda, y `resetSampleData` la **conserva**.

9. **API (feature 009, ADR-003)**: `apps/api` ofrece en `/api/v1` las mismas operaciones que la interfaz de servicios, con las mismas reglas y los mismos códigos de error, más `internal` (500). Responde siempre con `{ error: { code, message, details? } }` cuando algo falla. Mientras no haya autenticación, la API crea al arrancar un usuario por defecto, y la semilla de desarrollo (`npm run seed -w @game-journal/api`) carga los datos de ejemplo del mock. Desde la 010 el frontend usa la API por el proxy de Vite (`/api` → `http://localhost:3000`, en `server` y `preview`), y la API no tiene CORS: con un solo origen no hace falta, y sin él el navegador bloquea otros orígenes. Si en el despliegue la web y la API quedan en dominios distintos, se vuelve a añadir.

10. **Servicios HTTP (feature 010)**: `services/http` implementa la interfaz `Services` sobre `fetch` (`createHttpServices({ baseUrl, fetch })`, por defecto `/api/v1`), y es lo que exporta `services/index.ts`. Convierte la respuesta de error de la API en `ServiceError` con su código; un 500 de la API o una respuesta que no entiende es `internal`, y si la petición no llega (o el proxy responde ≥ 500 sin el formato de la API) es `network`. `ErrorState` muestra un mensaje distinto para cada uno. `SandboxService` ya no existe: el mock (`services/mock`) queda solo para los tests, que lo ponen en lugar de `services` con `vi.mock` en `test/setup.ts`. `services/http`, `errors.ts` y `types.ts` solo importan rutas relativas y `@game-journal/contracts`, para que el **test de contrato** de la API (`apps/api/src/contract/`) los ejecute contra la API real.

11. **Autenticación (feature 011, ADR-004)**: cuentas con email y contraseña (hash Argon2id). Access token JWT de 15 minutos, solo en memoria en la web y enviado en `Authorization: Bearer`; refresh token opaco en cookie `httpOnly`/`Secure`/`SameSite=Strict` con `Path=/api/v1/auth`, de 7 días, rotado en cada renovación y guardado con hash en una colección de sesiones. La API comprueba la sesión en cada petición autenticada, así que cerrar sesión o cambiar la contraseña invalidan los tokens al momento. Rutas públicas: `health` y `auth/register|login|refresh|logout`; en la web, `/login` y `/register`. Sin usuario por defecto: la semilla crea una cuenta de demostración.

12. **Catálogo de juegos (feature 012, ADR-005)**: la API consulta **IGDB** a través de un puerto `GameCatalogProvider` (`services/catalog/`), con un adaptador (token de Twitch en memoria, cola de 4 peticiones por segundo y 8 abiertas, timeout) y un proveedor falso para los tests. `GET /api/v1/catalog/search` y `/catalog/:igdbId` consultan en vivo; `POST /games` con `{ igdbId }` y `POST /entries/from-catalog` añaden el juego guardando una copia de sus datos, que se actualiza al abrir su ficha si tiene más de 7 días. Un fallo del proveedor es `provider_unavailable` (503) y no afecta al resto de la API. El catálogo solo ofrece videojuegos publicados (el adaptador descarta por plataforma los juguetes y discos). El navegador carga directamente las imágenes de IGDB y las miniaturas de los tráileres de `i.ytimg.com`; no se incrusta ningún vídeo.

13. **Capturas de las entradas (feature 013, ADR-006)**: se guardan en **Cloudinary** como recursos `authenticated` y se entregan con URLs firmadas calculadas por la API. La subida pasa por la API (`POST /api/v1/captures`, la imagen como cuerpo binario), que comprueba el contenido y quita los metadatos; la web reduce en el navegador (a 2560 px) lo que pasa de 4 MB o 25 MP. El almacenamiento está detrás de un puerto `CaptureStorage` (`services/captures/`), con un adaptador de Cloudinary y uno falso para los tests. Una captura queda suelta hasta guardar la entrada; la API limpia las sueltas y las de entradas purgadas. Un fallo del almacenamiento es `storage_unavailable` (503) y solo afecta a subir; leer las entradas no llama a Cloudinary.

## 4. Flujo de datos

```
Componente (feature) → hook → Service (interfaz) → servicios HTTP (createHttpServices) → /api/v1 (proxy de Vite) → API Express → MongoDB
```

En las fases 1 y 2 la implementación era el mock (`createMockServices`, con datos en TS y `localStorage`). Desde la 010 la app usa la HTTP y el mock queda solo para los tests; la capa superior no cambió: solo el objeto `services` que exporta `services/index.ts` (ADR-001).

La Fase 3 se entrega en este orden (ver PRD §7), cada feature con su spec aprobada:

1. **009 Base del backend:** `apps/api` (Express 5 + TypeScript + Mongoose), MongoDB (en desarrollo, local en Docker como replica set; Atlas como alternativa), validación con Zod en `contracts`, endpoints con su validación y semilla de desarrollo, con un usuario fijo. Su arquitectura está en ADR-003.
2. **010 Conectar el frontend:** servicios HTTP en el frontend (el mock queda solo para los tests), proxy de Vite, sin `SandboxService` en la app y sin CORS en la API. La web y la API se arrancan con dos comandos (`npm run dev` y `npm run dev:api`). Cierra el ADR-001.
3. **011 Autenticación:** registro, inicio y cierre de sesión con JWT y refresh token rotado (ADR-004), `userId` real y aislamiento de datos por usuario, cambiar contraseña, cerrar todas las sesiones, límite de intentos y cuenta de demostración en la semilla.
4. **012 Catálogo de juegos:** IGDB a través de la API (ADR-005), sin claves en el navegador. Refina `Game`, convierte la Colección en lo que el jugador añade y permite elegir un juego del catálogo al escribir en el diario.
5. **013 Subida de capturas:** hasta 3 capturas por entrada en Cloudinary, con URLs firmadas (ADR-006); se ven en grande en el libro y se pueden quitar.

## 5. Dependencias iniciales (solo las necesarias para 001)

`react`, `react-dom`, `react-router-dom`, `tailwindcss`, `vite`, `typescript`, `vitest`, `@testing-library/react`, `eslint`, `prettier`. Nada de backend, auth ni librerías de UI/animación hasta que se justifiquen.

Dependencias de la API (feature 009, justificadas en su plan): `express` 5, `mongoose`, `helmet` y `zod` (también en `contracts`); en desarrollo, `tsx`, `supertest` y `mongodb-memory-server`. Las variables de entorno las carga Node (`--env-file-if-exists`), sin `dotenv`. La 010 quitó `cors` (la web llega por el proxy de Vite) y no añadió dependencias: los servicios HTTP usan el `fetch` de la plataforma. La 011 añadió a la API `argon2` (hash Argon2id, nativa con binarios precompilados), `jose` (JWT, sin dependencias) y `express-rate-limit` (límite de intentos, en memoria); la cookie se lee sin `cookie-parser` y la aleatoriedad y los SHA-256 vienen de `node:crypto`. La web no añadió nada. La 013 tampoco: el adaptador de Cloudinary usa `fetch` y `node:crypto`, la subida usa `express.raw` y la web reduce las imágenes con `createImageBitmap` y `canvas`.

## 6. Decisiones pendientes

| # | Tema | Propuesta | Cuándo decidir |
|---|---|---|---|
| 1 | Tipografías (editorial + moderna + manuscrita) | **Delegado al agente:** Fraunces (editorial), DM Sans (UI), Caveat (manuscrita, solo acentos), vía `@fontsource` (sin CDN) | Plan 001 |
| 2 | Idioma de la UI | **Decidido:** español e inglés. Textos centralizados; el selector llega en la feature 008, en el perfil, con el idioma del navegador como valor inicial (inglés si no es `es` ni `en`) | — |
| 3 | Imágenes mock (portadas) | **Delegado al agente:** placeholders locales (SVG/gradiente), sin hotlinking | Plan 001 |
| 4 | Proveedor de datos de juegos | **Decidido (spec 012, ADR-005):** IGDB, consultado solo desde la API | — |
| 5 | Librería de iconos | **Decidido:** `lucide-react` | — |
| 6 | Validación en contracts | **Decidido (ADR-003):** Zod; esquemas compartidos por la API y el frontend, de los que se obtienen los tipos | — |
| 7 | Caché de datos del servidor en el frontend | **Decidido (spec 010):** se mantiene `useAsync`; TanStack Query solo si aparece una necesidad real | — |
| 8 | Qué pasa con `SandboxService` y el aviso de "los cambios no se conservan" | **Decidido (spec 010):** desaparecen de la app; el mock queda solo para los tests y los datos de ejemplo se cargan con la semilla de la API | — |
| 9 | Método de autenticación | **Decidido (spec 011, ADR-004):** access token JWT en memoria + refresh token rotado en cookie `httpOnly`, con sesiones en la base | — |
| 10 | Almacenamiento de imágenes | **Decidido (spec 013, ADR-006):** Cloudinary con URLs firmadas, detrás de un puerto | — |
| 11 | Build de producción de la API | Ejecutar con `tsx`, empaquetar con `tsup`/esbuild o compilar `contracts` (ADR-003 §1) | Al desplegar |

## 7. Riesgos

- **Estética vs. usabilidad/accesibilidad**: texturas, rotaciones y manuscrita pueden dañar contraste y legibilidad. Mitigación: tokens con contraste AA verificado, manuscrita solo en acentos.
- **Derivar el modelo mock del modelo real**: mock con forma distinta a la futura API obliga a reescribir. Mitigación: mock tipado con `contracts`.
- **Sobreingeniería de contracts/monorepo**: mantener `contracts` solo con tipos en fase 1.
- **Dependencia de datos externos** (IGDB): límites y condiciones de uso (no comercial, atribución). Mitigación (012): copia de los juegos de la colección, proveedor detrás de un puerto, cola de peticiones y límite por jugador; si el proyecto pasa a ser comercial, hay que pedir un acuerdo a IGDB.
- **Rendimiento de efectos visuales** en móvil (sombras, texturas). Mitigación: texturas ligeras (CSS/SVG), probar en móvil.
- **Autenticación tardía**: el modelo ya incluye `userId` en las entradas; el mock usará un usuario fijo.
