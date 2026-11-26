# 006 — Detalle del juego · Tasks

- **Estado:** Implementadas

Leyenda: `[ ]` pendiente · `[x]` completada **y verificada**. Las tareas con verificación _manual_ o _revisión visual_ las confirma el usuario. No empezar sin aprobación de spec, plan y tareas.

Los bloques siguen el orden del plan, de lo puro a lo visual: textos, lógica pura, hooks, la ficha, la Colección y el libro. Primero se entrega la **ficha** (bloque D, con una revisión visual al final), después la **Colección** (bloque E) y por último el **libro** (bloque F). Cada bloque deja `typecheck`, `lint` y `test` en verde antes de pasar al siguiente. No hay cambios en contratos, servicios ni dependencias.

## Bloque A — Textos

- [x] A1. En `lib/i18n/es.ts`, añadir el grupo `gameDetail` del plan 2.4: "Ficha del juego", "Volver a la Colección", las etiquetas Desarrollador / Año de lanzamiento / Géneros / Plataformas / Descripción, "No especificado", "Eliminar juego", "Juego no encontrado" y su descripción. _Verif.: `typecheck` e `i18n.test.ts` en verde._
- [x] A2. Crear `features/collection/gameRemovalTexts.ts` (`gameRemovalTexts(t, game, hasEntry)`) con el título, la descripción (con `sampleHint` para juegos de ejemplo) y los avisos de eliminado, restaurado y error que hoy calcula `CollectionPage`, y hacer que `CollectionPage` lo use. _Verif.: `CollectionPage.removal.test.tsx` sigue en verde sin cambios._

## Bloque B — Lógica pura (`lib/`)

- [x] B1. Mover `QUERY_KEYS` de `hooks/useCollectionView.ts` a `lib/collectionView.ts` como `COLLECTION_QUERY_KEYS` y usarlo desde el hook. _Verif.: `useCollectionView.test.tsx` y `CollectionPage.filters.test.tsx` en verde._
- [x] B2. Crear `lib/collectionLinks.ts` con `collectionParams(params)`, `gameDetailPath(gameId, params?)` y `collectionPath(params?)`. _Verif.: `collectionLinks.test.ts` (solo se conservan `q/status/genre/sort` y se descarta lo demás; sin parámetros no hay `?`; el id se codifica con `encodeURIComponent`; una búsqueda con espacios y acentos hace ida y vuelta)._
- [x] B3. Crear `lib/removedGame.ts` con `RemovedGame`, `removedGameState(removed)` y `readRemovedGame(state)`, como `journalTarget.ts`. _Verif.: `removedGame.test.ts` (ida y vuelta; `null`, texto, objeto vacío, `gameId` vacío o campos con tipos erróneos → `undefined`; el estado se puede clonar con `structuredClone`)._

## Bloque C — Hooks

- [x] C1. En `hooks/useRemoval.ts`, separar `offer(spec)` (ofrecer deshacer algo ya eliminado: restaurar → recargar → `afterRestore` → anunciar, con `guardRestore`) y hacer que `run` lo use tras eliminar. _Verif.: `useRemoval.test.tsx`: los tests existentes siguen en verde sin cambios, y nuevos tests de `offer` (deshacer restaura, recarga, llama a `afterRestore` y anuncia; un fallo al restaurar muestra el error; pulsar dos veces restaura una vez)._
- [x] C2. Crear `hooks/useGameDetail(gameId)`: `useLibrary()` + buscar el `CollectionItem` del juego; en `success` devuelve `item` (o `undefined` si no existe) y `reload`. La función de búsqueda no provoca recargas (el cargador de `useLibrary` sigue siendo estable). _Verif.: `useGameDetail.test.tsx` (juego con entrada, sin entrada, inexistente; estado de error con un servicio que falla)._

## Bloque D — Ficha del juego

- [x] D1. Crear `features/collection/GameDetailPage.tsx` con los estados de carga, error y no encontrado (`PageHeader` con "Ficha del juego" o "Juego no encontrado", `LoadingState`, `ErrorState`, `EmptyState` con "Volver a la Colección"), `useDocumentTitle` en cada estado, y añadir la ruta `collection/:gameId` en `app/routes.tsx`. _Verif.: `GameDetailPage.test.tsx` (carga y error con un único `h1`; id inexistente → "Juego no encontrado" con un `h1` y enlace a `/collection` con la consulta; título de la pestaña)._
- [x] D2. Mostrar la ficha: enlace "Volver a la Colección" (`collectionPath(collectionParams(params))`), `PageHeader` con el título del juego, portada en marco polaroid (`img` con `alt` o `CoverPlaceholder`, inclinación con `motion-safe:`) y un `dl` con desarrollador, año, géneros y plataformas (como etiquetas) y descripción; cada dato ausente o lista vacía muestra "No especificado". _Verif.: `GameDetailPage.test.tsx` (Stardew Valley muestra todos los datos; un juego creado con `createGame` muestra el marcador de portada y "No especificado" en los cinco datos; "Volver" conserva `q/status/genre/sort` y descarta otros parámetros)._
- [x] D3. Añadir la acción principal: con entrada, "Ver en el diario" (`journalTargetState({ kind: 'open' })`); sin entrada, "Escribir entrada" (`kind: 'new'`); ningún otro dato de la entrada en la ficha. _Verif.: `GameDetailPage.test.tsx` con `renderApp` (pulsar "Ver en el diario" abre el libro en esa entrada; "Escribir entrada" abre la página nueva con el juego elegido; la ficha de un juego con entrada no muestra su estado ni su valoración)._
- [x] D4. Comprobar que en `/collection/:gameId` la Sidebar y la MobileNav marcan "Colección" con `aria-current="page"`, y que abrir la dirección directamente muestra la ficha. _Verif.: test con `renderApp` en `/collection/game-stardew`._
- [x] D5. Añadir "Eliminar juego" como botón de icono (papelera) arriba a la derecha, en la fila de "Volver a la Colección", con nombre accesible y tooltip (cambiado tras la revisión visual; antes era un `Button danger` al final de la ficha) con `ConfirmDialog destructive` y los textos de `gameRemovalTexts`; al confirmar, `actions.deleteGame(id)` y `navigate(collectionPath(…), { state: removedGameState(…) })`; si falla, se queda en la ficha y muestra el error con `useUndoNotice` + `UndoNotice`; `busy` mientras actúa. _Verif.: `GameDetailPage.removal.test.tsx` con `useFastServices()` (los textos de la confirmación son los mismos que los del menú "⋯", con entrada, sin ella y de ejemplo; cancelar no elimina y devuelve el foco al botón; confirmar navega a `/collection` con la consulta; un `deleteGame` que falla deja la ficha con el aviso de error)._
- [x] D6. Revisión visual de la ficha a 360 px y ≥ 1280 px: portada encima en móvil y al lado en escritorio, títulos y descripciones largos, juego propio con todo "No especificado", estética Cozy Scrapbook, sin inclinación con movimiento reducido. _Verif.: revisión visual (usuario)._

## Bloque E — Colección

- [x] E1. En `components/ui/PolaroidCard.tsx`, añadir `href?: string`: el título se envuelve en un `Link`, y la portada en otro `Link` al mismo destino con `tabIndex={-1}` y `aria-hidden="true"`; sin `href`, la tarjeta queda igual. _Verif.: `ui.test.tsx` (con `href` hay un solo enlace accesible, con el título como nombre, y la portada es un enlace fuera del orden de tabulación; sin `href` no hay enlaces)._
- [x] E2. En `CollectionPage`, pasar `href={gameDetailPath(game.id, collectionQueryToParams(view.query))}` a cada tarjeta y marcar el enlace de la acción principal con `data-card-action`; cambiar el selector del foco tras eliminar o deshacer a `[data-game-id="…"] [data-card-action]`. _Verif.: `CollectionPage.test.tsx` (pulsar el título abre la ficha; con búsqueda y filtros la dirección los lleva; un solo enlace a la ficha por tarjeta) y `CollectionPage.removal.test.tsx` sigue en verde (el foco vuelve a la acción principal)._
- [x] E3. En `CollectionPage`, leer `readRemovedGame(location.state)` en el primer render, limpiar el estado con `navigate(…, { replace: true, state: null })` conservando la búsqueda, y ofrecer "Deshacer" con `removal.offer(…)` (protegido con un `ref` para el modo estricto), con `afterRestore` que pide el foco en la tarjeta restaurada. _Verif.: `GameDetailPage.removal.test.tsx` con `renderApp` (tras confirmar, la Colección no muestra el juego y aparece un único aviso "Deshacer" con el texto del menú; "Deshacer" devuelve el juego y su entrada y el foco va a su tarjeta; si la Colección queda vacía el aviso sigue; volver atrás o recargar no ofrece el aviso otra vez)._

## Bloque F — Libro

- [x] F1. En `features/journal/EntryFirstPage.tsx`, convertir el texto del `h2` en un `Link` a `gameDetailPath(game.id)`, conservando el `tabIndex={-1}` del `h2`. _Verif.: tests del libro (en lectura el título enlaza a `/collection/<id>`; en la página nueva y al editar no hay enlace; los tests de `JournalBook.openEntry` y de foco siguen en verde)._
- [x] F2. Comprobar el recorrido completo: desde el libro, pulsar el título abre la ficha, y "Volver a la Colección" lleva a `/collection` sin consulta. _Verif.: test con `renderApp`._

## Bloque G — Verificación final

- [x] G1. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y `npx prettier --check .` sin errores. _Verif.: comandos._
- [x] G2. Revisión de cobertura: cada criterio de aceptación 1-15 de la spec tiene un test o una comprobación manual (ver la tabla al final). _Verif.: revisión de la tabla contra los tests._
- [x] G3. Búsquedas de control: ningún componente importa `services/mock`; sin cambios en `packages/contracts`, servicios, datos mock, `package.json` ni `package-lock.json` (`git diff --stat`); sin textos de interfaz fuera de `lib/i18n/es.ts`; retirar las claves de i18n que no se usen. _Verif.: `grep` y revisión del diff._
- [x] G4. Checklist de accesibilidad: teclado completo (tarjeta → ficha → acción principal → eliminar → diálogo → "Deshacer" en la Colección); un solo enlace por tarjeta hacia la ficha; foco visible; un `h1` en cada estado de la ficha; el lector anuncia la portada y los datos "No especificado"; `prefers-reduced-motion`; zoom de texto al 200 %. _Verif.: manual (usuario)._
- [x] G5. Revisión responsive a 360 / 768 / 1280 px de la ficha, de la tarjeta con los enlaces nuevos y del título enlazado en el libro (sin scroll horizontal; el título del libro no choca con los botones de la esquina). _Verif.: manual (usuario)._
- [x] G6. Documentación: actualizar `prd.md` (5.2: la Colección abre la ficha; 5.3: la ficha existe con datos mock); proponer al usuario los cambios de `CLAUDE.md` (feature 006 implementada; ruta `/collection/:gameId`; `PolaroidCard` con `href`; `collectionLinks` y `removedGame`; `useRemoval.offer`; excepción del aviso "Deshacer"; título del libro enlazado); marcar spec, plan y tareas con su estado final (con `/sdd-verify`). _Verif.: revisión de los documentos y aprobación del usuario para `CLAUDE.md`._

## Cobertura de los criterios de aceptación

| Criterio                                            | Tareas         |
| --------------------------------------------------- | -------------- |
| 1 Dirección directa y Colección activa              | D1, D4         |
| 2 Título y portada abren la ficha; un solo enlace   | E1, E2         |
| 3 La consulta va y vuelve                           | B2, D2, E2     |
| 4 Datos de un juego completo                        | D2             |
| 5 Juego propio con "No especificado"                | D2, D6         |
| 6 Acción principal hacia el libro                   | D3             |
| 7 Sin datos de la entrada                           | D3             |
| 8 Eliminar: botón, confirmación y cancelar          | A2, D5         |
| 9 Tras eliminar: Colección, "Deshacer" y foco       | B3, C1, E3     |
| 10 Fallo al eliminar                                | D5             |
| 11 Título del libro enlazado solo en lectura        | F1, F2         |
| 12 Juego no encontrado                              | D1             |
| 13 Título de la pestaña                             | D1             |
| 14 Comandos y tests de la lógica de direcciones     | B2, G1         |
| 15 Revisión visual en 360 px y ≥ 1280 px            | D6, G5         |
