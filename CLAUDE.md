# CLAUDE.md

Este archivo ofrece orientación a Claude Code (claude.ai/code) cuando trabaja con el código de este repositorio.

## Proyecto

Game Journal: un diario personal de videojuegos con estética "cozy scrapbook". Es un monorepo con npm workspaces (`apps/web`, `packages/contracts`). Solo existe el frontend, que funciona con **datos mock**. `apps/api` (Express + MongoDB), la autenticación, la persistencia y los proveedores externos de juegos no se han construido todavía a propósito (ver `specs/decisions/ADR-001-frontend-first.md`).

## Flujo de trabajo (Spec Driven Development)

- El trabajo sigue Specify → Clarify → Plan → Tasks → Implement → Verify. Cada feature vive en `specs/features/NNN-nombre/` con `spec.md`, `plan.md` y `tasks.md`. **No se implementa nada sin una spec aprobada**, y no se amplía el alcance. `specs/constitution.md` contiene las reglas permanentes.
- Cada documento lleva `- **Estado:** …` en su cabecera, con un vocabulario cerrado. Solo la skill indicada cambia el estado, y siempre tras preguntar al usuario con `AskUserQuestion`:

  | Documento  | Ciclo de estados                                         | Quién lo cambia                                                                              |
  | ---------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
  | `spec.md`  | `Borrador` → `Clarificada` → `Aprobada` → `Implementada` | specify crea `Borrador`; clarify fija `Clarificada` y `Aprobada`; verify fija `Implementada` |
  | `plan.md`  | `Borrador` → `Aprobado` → `Implementado`                 | plan (aprobación); verify                                                                    |
  | `tasks.md` | `Borrador` → `Aprobadas` → `Implementadas`               | tasks (aprobación); verify                                                                   |

  Si se edita de fondo un documento `Aprobado`, vuelve a `Borrador` y hay que reaprobarlo (y revisar los documentos que dependen de él).

- Las features 001 (`001-app-shell`), 002 (`002-journal-book`), 003 (`003-create-edit-entries`), 004 (`004-collection-navigation`) y 005 (`005-delete-entries-games`) están implementadas. La siguiente feature necesita una spec nueva y la aprobación del usuario antes de empezar.
- Una tarea se marca `[x]` en `tasks.md` solo después de verificarla. Las comprobaciones visuales (aspecto, responsive) las verifica el usuario, no Claude.
- Se habla con el usuario en español; el código, los identificadores y los mensajes de commit van en inglés.
- No ejecutar nunca `git commit` por iniciativa propia. El usuario quiere ver el mensaje exacto del commit antes de que se ejecute, y ha pedido que no se añada la línea `Co-Authored-By`.
- Las decisiones de producto confirmadas (stack, estilo Cozy Scrapbook, una entrada editable por juego, autenticación posterior) no cambian sin justificación y aprobación.

## Comandos

Ejecutar desde la raíz del repositorio:

```bash
npm install
npm run dev          # Vite en http://localhost:5173
npm run build        # tsc + vite build (apps/web)
npm run typecheck    # todos los workspaces
npm run lint         # eslint . (incluye jsx-a11y)
npm test             # vitest run (apps/web)
npx prettier --check .
```

Un solo archivo de test, o un test por nombre:

```bash
npm test -w @game-journal/web -- src/lib/library.test.ts
npm test -w @game-journal/web -- -t "patrón"
```

Problemas conocidos:

- Pasar flags a través del script raíz (`npm run dev -- --port 5199`) no los reenvía bien. Para flags personalizados, ejecutar `npx vite --port 5199` desde `apps/web`.
- Los tests usan **happy-dom**, no jsdom: con Node 22.14, jsdom 30 (por `undici` 8) hace fallar el worker de vitest, y vitest 4 + jsdom provocó un bug del resolvedor de npm. No volver a jsdom sin comprobarlo antes.
- TypeScript está fijado en ~6.0 y ESLint en 9, porque typescript-eslint (`<6.1`) y eslint-plugin-jsx-a11y (`eslint <=9`) todavía no soportan versiones mayores más nuevas.
- Si `npm install` falla con `Cannot read properties of null (reading 'edgesOut')`, borrar `node_modules` y `package-lock.json` y reinstalar.

## Arquitectura

La regla clave: **los componentes nunca tocan datos mock.** El flujo es

`página/componente → hook → interfaz de servicio (src/services/types.ts) → servicio mock → datos mock`

- `apps/web/src/services/index.ts` exporta el objeto `services` activo (implementación mock con un retardo simulado de 250 ms). Cambiar a servicios HTTP en la fase de backend no debería obligar a tocar ninguna vista. Por eso los métodos de servicio devuelven `Promise`, y el mock devuelve copias hechas con `structuredClone`. Solo `services/` puede importar desde `services/mock`. Los servicios también escriben: `JournalService.createEntry/updateEntry` y `GameService.createGame`. La regla de una entrada por juego la hace cumplir el servicio con un `ServiceError` de código `duplicate_entry`, no solo la interfaz. El mock guarda lo que crea el usuario en `localStorage` (clave `game-journal:v1`, ADR-002) y **solo `services/mock/store.ts` lo toca**; si no está disponible, sigue en memoria. Los servicios también **eliminan y deshacen**: `JournalService.deleteEntry/restoreEntry` y `GameService.deleteGame/restoreGame`. Se restaura por `id`: el servicio guarda lo eliminado (en el mock, una papelera **en memoria**, que se pierde al recargar). Eliminar un juego, de ejemplo o propio, elimina también su entrada, como una sola operación del servicio; eliminar una entrada no toca su juego. Restaurar se rechaza con `duplicate_entry` (el juego ya tiene otra entrada), `duplicate_game` (ya existe un juego con ese título) o `not_found`. Los juegos de ejemplo eliminados se guardan en el campo opcional `removedGameIds` de la instantánea, **sin subir la versión** (así lo ya guardado se sigue leyendo; ADR-002). `SandboxService` (`getStatus`, `resetSampleData`) existe **solo en el mock** y también devuelve lo eliminado. `createMockServices({ delayMs, storage })` acepta un almacenamiento falso, y con `storage: null` usa solo memoria.
- Los tipos de dominio (`User`, `Game`, `JournalEntry`, `GameStatus`, `CategoryRatings`) viven en `packages/contracts` y se consumen como código fuente TypeScript (`main` apunta a `src/index.ts`; no hay paso de build). Se importan como `@game-journal/contracts`. Los datos mock están tipados con ellos.
- La carga de datos pasa por `hooks/useAsync` (`loading | success | error`). La función de carga que se le pasa **debe ser referencialmente estable** (función a nivel de módulo o `useCallback`); una función nueva vuelve a disparar la carga. `hooks/useLibrary` carga juegos y entradas y ejecuta la lógica pura de `lib/library.ts` (`buildLibrary`, `computeStats`) para producir la colección, el diario (de más reciente a más antiguo; el libro lo reordena con `chronological`, de más antiguo a más reciente) y las estadísticas. La lógica de negocio va en `lib/` o en hooks, no en los componentes. `useAsync` devuelve además `reload()`, que vuelve a pedir los datos **sin pasar por `loading`** (así el libro no se desmonta al guardar).
- Rutas: `app/routes.tsx` exporta la tabla de rutas (para que los tests usen `createMemoryRouter`); `app/App.tsx` la envuelve en `createBrowserRouter`. `AppLayout` aporta el enlace "saltar al contenido", la Sidebar (escritorio), la MobileNav (barra inferior, por debajo de `md`) y el Header, y da foco a `<main>` al cambiar de ruta. Las páginas de cada feature están en `features/<nombre>/`; los componentes compartidos con conocimiento del dominio están en `components/`, y las piezas genéricas del Design System en `components/ui/`.
- Todo el texto de la interfaz está en `lib/i18n/es.ts`, y se usa con `useT()` / `t(clave, params)` (las claves se comprueban en tiempo de compilación; admite marcadores `{nombre}`). Solo existe el español; la estructura está preparada para añadir inglés y un selector de idioma (una feature futura). Nunca escribir textos visibles al usuario directamente en los componentes.
- Los estilos usan Tailwind CSS v4, con los tokens definidos en `@theme` dentro de `apps/web/src/styles.css` (paleta `cream/paper/cocoa/sage/rose/orange/blue` más las variantes `*-deep`, fuentes `display/sans/hand`, `shadow-paper`). Los pares de color de texto se comprobaron contra WCAG AA; al añadir combinaciones de color nuevas hay que volver a comprobar el contraste (≥ 4.5:1). Los elementos decorativos llevan `aria-hidden` y el movimiento (inclinación, elevación al pasar el ratón) se condiciona con `motion-safe:`.
- `/journal` es **un libro** (`features/journal/JournalBook.tsx`): portada cerrada, una doble página por entrada en pantallas anchas (≥ 720 px de ancho del libro; una sola página por debajo) y capturas de una en una con flechas hasta 550 px. La navegación es lógica pura y testeada en `lib/book.ts`; el diseño se mide sobre el contenedor con `hooks/useBookLayout` (`ResizeObserver`; devuelve `[ref, layout, compact]`) y el movimiento reducido con `hooks/usePrefersReducedMotion`. El DOM real siempre muestra la entrada actual: las animaciones (abrir/cerrar la portada, pasar página) son **capas decorativas** (`aria-hidden`, `inert`, `pointer-events: none`, solo `transform`/`opacity`) que se retiran con `animationend` y un temporizador de seguridad (`BOOK_ANIMATION_SAFETY_MS`), y se omiten con movimiento reducido. Mientras animan se ignoran las pulsaciones. Los estilos del libro (papel, cuero, hojas, fotogramas clave) están en `features/journal/book.css`; los tokens propios (`page`, `leather`, `gold`, `star-gray`, `star-off`…) en `styles.css`, con contraste comprobado en `styles.test.ts` (las estrellas sin valorar `star-off` son una excepción documentada: el estado siempre se anuncia como texto). El libro se abre en la **primera** entrada (la más antigua). También se escribe en él: el lápiz flotante (`NewEntryPencil`) abre la "página nueva", que es una entrada virtual en el índice `total`, y el lápiz pequeño (`EditPencil`) edita la entrada que se ve (`EditSpread`, `EditFirstPage`, `EditSecondPage`). `hooks/useBookEditing` guarda el modo (`reading | new | editing`), el borrador, la validación, el guardado y la confirmación de salida: **toda salida pasa por `guard(acción)`**. `JournalPage` conecta `useUnsavedChangesGuard` (`useBlocker`), el aviso de almacenamiento y el destino que llega de la Colección por estado de navegación (`lib/journalTarget.ts`: `newEntryGameId` para escribir una entrada nueva y `openEntryGameId` para abrir la que un juego ya tiene; `JournalBook` lo recibe como `startNewEntryFor` / `openEntryFor`, se lee una sola vez, y al abrir una entrada el libro llega abierto, sin animar la portada y con el foco en el título). Una entrada en lectura se elimina con la papelera (`RemoveEntryButton`, junto al lápiz de editar; no existe en la página nueva ni al editar): pregunta antes con `ConfirmDialog` (`destructive`, y `busy` mientras actúa), el libro muestra la entrada anterior (`positionAfterRemoval`, sin animar) y `UndoNotice` ofrece "Deshacer", que pasa por `guard` y lleva el libro a la entrada restaurada con el mismo mecanismo que tras guardar (`pendingEntry`). Con el libro de una sola página, el título y la cabecera de la segunda página empiezan **debajo** de los botones de la esquina (`clearOfButtons`), y las filas bajo el libro dejan sitio al lápiz flotante (`.book-pencil-clear`).
- La Colección (`features/collection/`) se busca, filtra y ordena en el cliente. La lógica pura está en `lib/collectionView.ts` (`applyCollectionQuery`, `availableGenres`, `parseCollectionQuery`, `collectionQueryToParams`) y `hooks/useCollectionView` la une con la URL: búsqueda, estado, género y orden viven en `/collection?q=&status=&genre=&sort=` (los valores por defecto no aparecen y los desconocidos se ignoran). Se escribe con `replace` y `flushSync` para que "Atrás" salga de la Colección y la búsqueda no pierda letras. Estado y orden son `components/ui/ChipGroup` (radios nativos con aspecto de chip); el género es un `select`; todo va en un panel plegable (`hidden`) que se abre solo si la URL trae filtros. `CollectionFilters` recibe la consulta por props y no conoce el router. Cada tarjeta tiene una sola acción **principal**: "Escribir entrada" o "Ver en el diario"; además lleva el menú "⋯" (`GameMenu`, hueco `menu` de `PolaroidCard`) con "Eliminar juego". El estado de eliminar (confirmación, aviso y foco) vive en `CollectionPage`, no en `CollectionView`, para que el aviso sobreviva a una Colección que se queda vacía; tras eliminar el foco va a la tarjeta siguiente (`neighbourId`), a la búsqueda o al estado vacío.
- Eliminar y deshacer comparten `hooks/useRemoval` (eliminar → recargar → ofrecer deshacer; restaurar → recargar → anunciar; una sola ejecución por vez), `hooks/useUndoNotice` (**un solo aviso por vista**: uno nuevo sustituye al anterior y desaparece al cambiar de vista), `hooks/useDismissTimer` (10 s, en pausa mientras haya foco o puntero encima, y vuelve a contar completo) y `components/ui/UndoNotice` (dos regiones `aria-live` siempre montadas; la de fallos es `assertive` **sin** `role="alert"`, para que una página sin avisos no tenga ningún `alert`). `Button` tiene la variante `danger` (`rose-deep`).

## Convenciones a tener en cuenta

- TypeScript estricto (`noUncheckedIndexedAccess`, `verbatimModuleSyntax`); usar el alias `@/` para `apps/web/src`.
- Cada vista renderiza exactamente un `h1` (mediante `PageHeader`) y llama a `useDocumentTitle`. No usar `<header>` dentro del contenido de las páginas: contaría como un segundo landmark de banner en los tests.
- Los tests viven junto al código (`*.test.ts(x)`). Por defecto no hacen falta temporizadores simulados (solo los tests de animaciones del libro, que usan `vi.useFakeTimers()` para el temporizador de seguridad): los tests de servicios usan `createMockServices()` sin retardo, y los tests de vistas sobrescriben los servicios con `vi.spyOn(services.x, 'method')`. **Los tests parten de movimiento reducido** (`window.matchMedia` simulado en `test/setup.ts`): para probar animaciones hay que llamar a `allowMotion()` de `test/motion.ts`. Hay que esperar a la interfaz asíncrona (por ejemplo el saludo del header) antes de terminar un test, para evitar actualizaciones de estado tardías (para esperar la carga, aguardar el texto "Cargando…" y no cualquier `role="status"`: la Colección tiene otro para el contador de juegos). Los focos que se mueven en un efecto (tras eliminar, deshacer o guardar) se comprueban con `await waitFor(() => expect(...).toHaveFocus())`, porque con la máquina cargada el elemento aparece antes que el efecto. Los tests que escriben usan `useFastServices()` (`test/fastServices.ts`: servicios sin retardo sobre un almacenamiento falso). Las vistas con `useBlocker` o enlaces con estado se renderizan con `renderView`, `renderRoutes` o `renderApp` (`test/renderRoutes.tsx`), porque necesitan un router de datos. El objeto `services` global conserva sus datos en memoria durante todo el archivo de test: quien escriba por él debe llamar a `services.sandbox.resetSampleData()`.
