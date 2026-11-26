# 006 — Detalle del juego · Plan

- **Estado:** Implementado

## 1. Enfoque

Construir de lo puro a lo visual, como en las features anteriores. La ficha es una vista nueva que **solo lee** con lo que ya existe (`useLibrary`), y la única escritura (eliminar) reutiliza el servicio y los textos de la 005. Lo delicado es que el aviso "Deshacer" llegue a la Colección: se resuelve con **estado de navegación**, el mismo mecanismo que ya usa la Colección para abrir el libro (`journalTarget`).

1. **Lógica pura (`lib/`):** direcciones de la ficha y de vuelta a la Colección, y el estado de navegación "juego eliminado".
2. **Hooks:** `useGameDetail` (busca el juego en la biblioteca) y `useRemoval` dividido en "eliminar" y "ofrecer deshacer".
3. **Textos** (`es.ts`) y textos compartidos de eliminar un juego.
4. **Ficha:** `GameDetailPage` y su ruta.
5. **Colección:** título y portada enlazan a la ficha; recibe el aviso "Deshacer" al llegar desde una ficha.
6. **Libro:** el título del juego enlaza a su ficha.
7. **Documentación y verificación final.**

Sin cambios en `packages/contracts`, servicios, formato guardado ni dependencias.

## 2. Cambios por área

### 2.1 Contratos y servicios

**Ninguno.** La ficha lee con `services.games.listGames` y `services.journal.listEntries` a través de `useLibrary` (necesita saber si el juego tiene entrada, y `buildLibrary` ya lo calcula). Eliminar usa `GameService.deleteGame` / `restoreGame` de la 005, a través de `useJournalActions`.

> `GameService.getGame(id)` existe, pero no dice si hay entrada: usarlo obligaría a una segunda petición y a repetir la relación juego ↔ entrada. Se descarta (ver §3).

### 2.2 Lógica pura (`apps/web/src/lib/`)

**`collectionLinks.ts`** (nuevo, con tests)

```ts
/** Only the Collection's own parameters (q, status, genre, sort), as they come; the rest is dropped. */
export function collectionParams(params: URLSearchParams): URLSearchParams;
/** `/collection/<id>` plus the Collection's parameters, if any. The id is encoded. */
export function gameDetailPath(gameId: string, params?: URLSearchParams): string;
/** `/collection` plus the Collection's parameters, if any. */
export function collectionPath(params?: URLSearchParams): string;
```

- La tarjeta construye su enlace con `gameDetailPath(game.id, collectionQueryToParams(view.query))`: la consulta ya sin valores por defecto (004).
- La ficha **no interpreta** la consulta (no necesita los géneros): solo la conserva con `collectionParams` para "Volver a la Colección" y para volver tras eliminar. La Colección la vuelve a leer con `parseCollectionQuery`, que ya ignora lo desconocido.
- `QUERY_KEYS` sale de `hooks/useCollectionView.ts` y pasa a `lib/collectionView.ts` como `COLLECTION_QUERY_KEYS`, para que hook y enlaces compartan la lista.

**`removedGame.ts`** (nuevo, con tests), gemelo de `journalTarget.ts`

```ts
export interface RemovedGame { gameId: string; title: string; hadEntry: boolean }
/** The navigation state that tells the Collection a game was just removed from its page. */
export function removedGameState(removed: RemovedGame): Record<string, unknown>;
/** Reads it back; anything unexpected is "nothing was removed". */
export function readRemovedGame(state: unknown): RemovedGame | undefined;
```

Solo viajan datos (el estado del historial debe poder clonarse); la función de deshacer la crea la Colección al llegar.

### 2.3 Hooks

**`useRemoval`**: se separa la segunda mitad de `run` en una función pública:

```ts
/** Offers to undo something that is already removed: undo → restore → reload → afterRestore → announce. */
offer(spec: Pick<RemovalSpec, 'restore' | 'removedMessage' | 'restoredMessage' | 'afterRestore' | 'guardRestore'>): void;
```

`run` pasa a ser "eliminar → recargar → `afterRemove` → `offer(spec)`", con el mismo comportamiento que hoy (sus tests no cambian). La Colección usa `offer` cuando llega un `RemovedGame`.

**`useGameDetail(gameId)`** (nuevo): `useLibrary()` + buscar el `CollectionItem` del juego. Devuelve el estado de `useAsync` y, en `success`, `item: CollectionItem | undefined` (`undefined` = no encontrado), más `reload`.

### 2.4 Textos (`lib/i18n/es.ts`)

Nuevas claves `gameDetail.*`:

| Clave                                     | Texto                                    |
| ----------------------------------------- | ---------------------------------------- |
| `gameDetail.title`                        | Ficha del juego (h1 mientras carga o si falla) |
| `gameDetail.back`                         | Volver a la Colección                    |
| `gameDetail.developer` / `releaseYear` / `genres` / `platforms` / `description` | Desarrollador / Año de lanzamiento / Géneros / Plataformas / Descripción |
| `gameDetail.unspecified`                  | No especificado                          |
| `gameDetail.openFor`                      | Abrir la ficha de {title} (nombre accesible del enlace de la tarjeta, si hace falta) |
| `gameDetail.remove`                       | Eliminar juego                           |
| `gameDetail.notFoundTitle` / `notFoundDescription` | Juego no encontrado / Puede que se haya eliminado o que la dirección no sea correcta. |

La acción principal reutiliza `collection.writeEntry` / `collection.viewEntry`; la confirmación y los avisos, `collection.remove.*` (mismos textos que el menú "⋯", RF-6).

Los textos de eliminar un juego (título, descripción con `sampleHint`, avisos) se calculan hoy dentro de `CollectionPage`. Se mueven a **`features/collection/gameRemovalTexts.ts`** (`gameRemovalTexts(t, game, hasEntry)`), usado por la Colección y por la ficha, para que no se desincronicen.

### 2.5 Ficha (`features/collection/GameDetailPage.tsx`, nueva)

Vive en `features/collection/` porque la ruta y los textos son de la Colección; así no hay dependencias entre features.

- **Ruta:** `{ path: 'collection/:gameId', element: <GameDetailPage /> }` en `app/routes.tsx`. Los `NavLink` de Sidebar y MobileNav no usan `end` para `/collection`, así que la Colección ya queda marcada en `/collection/:id` (se cubre con un test).
- **Estados:**
  - `loading` / `error`: `PageHeader` con `gameDetail.title` + `LoadingState` / `ErrorState` (RF-10: siempre un `h1`).
  - No encontrado: `PageHeader` con `gameDetail.notFoundTitle` + `EmptyState` con el enlace "Volver a la Colección" (RF-9).
  - Encontrado: lo de abajo. `useDocumentTitle` con el título que corresponda en cada estado.
- **Diseño:** enlace "← Volver a la Colección" encima del `PageHeader` (título del juego como `h1`). Debajo, una rejilla: en móvil, portada arriba y datos debajo; desde `md`, portada a la izquierda (≈ 1/3) y datos a la derecha.
  - **Portada:** marco polaroid (`bg-paper p-3 shadow-paper`, inclinación `motion-safe:-rotate-1`) con `img` (`alt` = `game.coverAlt`) o `CoverPlaceholder`. No reutiliza `PolaroidCard` (que es una tarjeta de lista con título y acciones); sí sus clases y el marcador.
  - **Datos:** un `dl` con Desarrollador, Año de lanzamiento, Géneros y Plataformas (estos dos como `ul` de etiquetas `rounded-full bg-cream px-3 text-sm text-cocoa`, un par ya comprobado), y Descripción. Cada valor ausente o lista vacía muestra `gameDetail.unspecified` en `text-cocoa-soft` (par ya comprobado).
  - **Acción principal:** `Link` a `/journal` con `journalTargetState({ kind: entry ? 'open' : 'new', gameId })`, con `buttonStyles('primary')`.
  - **Eliminar:** botón de icono (papelera `Trash2`, `text-rose-deep` sobre `bg-paper`) arriba a la derecha, en la fila de "Volver a la Colección", con `aria-label` y `title` "Eliminar juego" → `ConfirmDialog destructive` con los textos de `gameRemovalTexts`. Al confirmar: `actions.deleteGame(id)`; si va bien, `navigate(collectionPath(params), { state: removedGameState(...) })`; si falla, se queda en la ficha y muestra el error con su propio `useUndoNotice` + `UndoNotice` (como la 005). Mientras actúa, `busy`. Cancelar devuelve el foco al botón (`ConfirmDialog` ya lo hace).
- La ficha **no** usa `useRemoval.run`: tras eliminar la vista se desmonta, y el deshacer lo ofrece la Colección.

### 2.6 Colección (`features/collection/CollectionPage.tsx`, `components/ui/PolaroidCard.tsx`)

- **`PolaroidCard`** gana `href?: string`. Con él:
  - el **título** se envuelve en un `Link` (el único foco de la tarjeta hacia la ficha, con el título como nombre accesible);
  - la **portada** se envuelve en otro `Link` al mismo destino con `tabIndex={-1}` y `aria-hidden="true"` (clicable con el ratón y el dedo, invisible para teclado y lectores: RF-2, "un solo enlace por tarjeta").
  - Es la primera pieza de `components/ui/` que importa `react-router-dom`; se acepta porque la app entera vive dentro del router y la alternativa (pasar un componente de enlace) complica una tarjeta sencilla.
- **El foco tras deshacer** hoy busca el primer `a` de la tarjeta (`[data-game-id="…"] a`). Con los enlaces nuevos el primero sería la portada. Se cambia a un atributo explícito (`data-card-action`) en el enlace de la acción principal, para mantener el comportamiento de la 005.
- **Aviso al llegar desde una ficha:** como `JournalPage` con `journalTarget`, se lee `readRemovedGame(location.state)` en el primer render y se limpia el estado con `navigate(..., { replace: true, state: null })` conservando la búsqueda. Con el dato leído, un efecto (protegido con un `ref` para que el modo estricto no lo ofrezca dos veces) llama a `removal.offer(...)` con `restore: () => actions.restoreGame(id)`, los textos de `gameRemovalTexts` y `afterRestore` que pide el foco en su tarjeta.

### 2.7 Libro (`features/journal/EntryFirstPage.tsx`)

El texto del `h2` pasa a ser un `Link` a `gameDetailPath(game.id)` (sin consulta). El `h2` mantiene `tabIndex={-1}`, porque el libro le da el foco al abrir una entrada. `EntryFirstPage` solo se usa en lectura; la página nueva y la edición (`EditFirstPage`) no cambian (RF-8). Con el libro en lectura no hay cambios sin guardar, así que salir no pasa por la confirmación; si los hubiera, `useUnsavedChangesGuard` ya bloquea cualquier navegación.

## 3. Decisiones técnicas

| Decisión | Justificación | Alternativa descartada |
| --- | --- | --- |
| **La ficha lee con `useLibrary`** | Un solo origen para "tiene entrada" (`buildLibrary`); cero cambios en servicios | `getGame(id)` + buscar la entrada: dos peticiones y lógica duplicada |
| **"Deshacer" viaja por estado de navegación** (`removedGame`) y lo ofrece la Colección | Mismo patrón probado que `journalTarget`; no cambia `useUndoNotice` ni el layout; desaparece solo al recargar | Aviso compartido en `AppLayout` (contexto global): cambia una regla de la 005 para todas las vistas y añade estado global |
| **`useRemoval.offer` separado de `run`** | La Colección necesita "ofrecer deshacer" sin eliminar; se reutiliza el mismo flujo de restaurar, recargar, foco y anuncio | Duplicar ese flujo en `CollectionPage` |
| **La ficha conserva la consulta sin interpretarla** | No necesita géneros ni el orden; la Colección ya valida al leer | Parsear y reescribir la consulta en la ficha |
| **Portada como segundo enlace con `tabIndex=-1` y `aria-hidden`** | Clicable, pero un solo enlace para teclado y lectores; sin enlaces anidados | Enlace "estirado" sobre toda la tarjeta: tapa el botón y el menú |
| **`PolaroidCard` con `href`** | La tarjeta coloca los enlaces donde corresponde (título, foto) | Hueco `renderLink`: más complejo para un único uso |
| **La ficha en `features/collection/`** | Comparte ruta, textos y textos de eliminar con la Colección | `features/game-detail/`: dependencia entre features para los textos de eliminar |
| **Textos de eliminar en `gameRemovalTexts.ts`** | La spec exige los mismos textos en tarjeta y ficha | Copiar las condiciones en las dos vistas |

## 4. Dependencias nuevas

Ninguna.

## 5. Impacto en documentos base

- `data-model.md`, `architecture.md`: sin cambios. No hace falta ADR.
- Al verificar: `prd.md` (5.2: la Colección abre la ficha; 5.3: la ficha existe con datos mock) y `CLAUDE.md` (ruta `/collection/:gameId`, `PolaroidCard` con `href`, `removedGame`, `useRemoval.offer`, excepción del aviso).
- Las specs 004 y 005 no se reescriben: la 006 documenta en su Contexto lo que cambia.

## 6. Estrategia de verificación

**Tests automáticos**

| Archivo | Qué cubre | Criterios |
| --- | --- | --- |
| `lib/collectionLinks.test.ts` | Solo se conservan `q/status/genre/sort`; sin consulta no hay `?`; el id se codifica | 3 |
| `lib/removedGame.test.ts` | Ida y vuelta; estados inesperados → `undefined` | 9 |
| `hooks/useRemoval.test.tsx` | `offer`: deshacer restaura, recarga, llama a `afterRestore` y anuncia; fallo → aviso de error; `run` igual que antes | 9 |
| `features/collection/GameDetailPage.test.tsx` | Datos completos; juego propio con "No especificado" en cada campo; acción principal según haya entrada (y destino en el libro); sin datos de la entrada; "Volver" con la consulta; no encontrado (un `h1`); carga y error con `h1`; título de la pestaña; Colección con `aria-current` | 1, 4-7, 12, 13 |
| `GameDetailPage.removal.test.tsx` | Confirmación con los textos del menú; cancelar no elimina; confirmar → Colección con filtros, sin el juego y con "Deshacer"; deshacer → juego de vuelta y foco en su tarjeta; fallo → sigue en la ficha con el aviso | 8-10 |
| `CollectionPage.test.tsx` (ampliado) | Título enlaza a la ficha con la consulta; la portada es un enlace oculto a lectores y fuera del orden de tabulación; un solo enlace a la ficha por tarjeta; la 005 sigue pasando | 2, 3 |
| `JournalBook.*.test.tsx` / `EntryFirstPage` (ampliado) | En lectura el título enlaza a la ficha; en la página nueva y al editar no | 11 |

Los tests de vistas usan `renderRoutes` / `renderApp` (`test/renderRoutes.tsx`) y `useFastServices()` los que eliminan, como en la 005.

**Comprobaciones finales:** `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npx prettier --check .` (criterio 14).

**Checklist manual (usuario)** — criterio 15: ficha en 360 px y ≥ 1280 px; portada y datos bien colocados; títulos y descripciones largos; juego propio con todo "No especificado"; foco visible en enlaces y botones; estética Cozy Scrapbook; movimiento reducido sin inclinación.

## 7. Riesgos

| Riesgo | Mitigación |
| --- | --- |
| El modo estricto ejecuta dos veces el efecto y ofrece dos avisos o limpia el estado antes de leerlo | Leer en `useState(() => …)` (como `JournalPage`) y proteger `offer` con un `ref`; test con el árbol real |
| "Atrás" tras eliminar vuelve a la ficha de un juego que ya no existe | Es el caso "Juego no encontrado" (RF-9), con su enlace de vuelta |
| El enlace del `h2` en el libro rompe el foco al abrir una entrada o la animación | El `h2` conserva `tabIndex=-1`; los tests de `openEntry` del libro siguen pasando |
| El cambio del selector de foco en la Colección rompe los tests de la 005 | Atributo `data-card-action` explícito y los tests de eliminación de la Colección como red |
| Un `id` con caracteres raros rompe la dirección | `encodeURIComponent` en `gameDetailPath`; React Router decodifica el parámetro |
