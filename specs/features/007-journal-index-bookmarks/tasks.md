# 007 — Índice del diario y marcapáginas · Tasks

- **Estado:** Implementadas

Leyenda: `[ ]` pendiente · `[x]` completada **y verificada**. Las tareas con verificación _manual_ o _revisión visual_ las confirma el usuario. No empezar sin aprobación de spec, plan y tareas.

Los bloques siguen el orden del plan, de lo puro a lo visual:

- **A–C**: contratos y servicio.
- **D**: lógica pura.
- **E**: el hook.
- **F**: textos y estilos.
- **G**: el **índice** en el libro, todavía sin marcapáginas. Termina con una revisión visual.
- **H**: los **marcapáginas**. Termina con la primera iteración visual en móvil.
- **I**: verificación.

Cada bloque deja `typecheck`, `lint` y `test` en verde antes de pasar al siguiente. Sin dependencias nuevas.

## Bloque A — Contratos

- [x] A1. Crear `packages/contracts/src/bookmark.ts` con `BOOKMARK_STYLES`, `BookmarkStyle`, `BOOKMARK_COLORS`, `BookmarkColor`, `BOOKMARK_LIMIT = 8`, `BookmarkLook` y `Bookmark` (`entryId`, `userId`, `style`, `color`, `createdAt`), y exportarlo desde `index.ts`. _Verif.: `npm run typecheck`._

## Bloque B — Interfaz del servicio y almacenamiento del mock

- [x] B1. En `services/types.ts`, añadir `BookmarkService` (`listBookmarks`, `addBookmark`, `updateBookmark`, `removeBookmark`, con la documentación de sus errores) y `Services.bookmarks`. En `services/errors.ts`, añadir los códigos `duplicate_bookmark` y `bookmark_limit`. _Verif.: `typecheck` (falla hasta C1; se cierra junto con C1)._
- [x] B2. En `services/mock/store.ts`, añadir `Snapshot.bookmarks?` con su validación (`isBookmark`: textos, estilo y color dentro de sus listas). Un campo inválido deja la instantánea ilegible y la versión no cambia. Añadir `bookmarks()` (solo los de entradas que existen), `addBookmark`, `replaceBookmark` y `removeBookmark`. `save()` guarda la lista filtrada. _Verif.: `store.test.ts`: se guarda y se relee; una instantánea sin el campo se lee entera y sin marcapáginas; un campo inválido la deja ilegible; se ignoran los marcapáginas de entradas que no existen._
- [x] B3. En el store, `removeEntry` y `removeGame` quitan el marcapáginas de la entrada en la **misma** escritura, sin llevarlo a la papelera. `restoreEntry` y `restoreGame` no lo devuelven, y `reset()` los vacía. _Verif.: `store.test.ts`: eliminar y restaurar deja la entrada sin marcapáginas; un solo `setItem` por eliminación; `reset` borra los marcapáginas._

## Bloque C — Servicio mock

- [x] C1. En `services/mock/index.ts`, implementar `bookmarks` con `perform` y copias. `addBookmark` comprueba que la entrada exista (`not_found`), que no tenga ya uno (`duplicate_bookmark`), el límite (`bookmark_limit`) y el estilo y el color (`invalid`). `updateBookmark` y `removeBookmark` dan `not_found` si no hay marcapáginas. `createdAt` es el momento de ponerlo. _Verif.: `services.bookmarks.test.ts` con `createMockServices()`: poner, cambiar y quitar; cada error; el noveno da `bookmark_limit`; lo devuelto es una copia._
- [x] C2. Comprobar los servicios de 003/005 con marcapáginas. _Verif.: `services.bookmarks.test.ts`: `journal.deleteEntry` y `games.deleteGame` quitan el marcapáginas y `restoreEntry`/`restoreGame` devuelven la entrada sin él; `sandbox.resetSampleData` los borra; con un almacenamiento falso persisten entre dos `createMockServices`._

## Bloque D — Lógica pura (`lib/`)

- [x] D1. Crear `lib/bookPlace.ts` con `BookPlace`, `INDEX_ROWS_PER_PAGE = 7`, `INDEX_START`, `indexPageCount`, `indexRows` y `clampPlace`. _Verif.: `bookPlace.test.ts`: 0 filas → 1 página; 7 → 1; 8 → 2; 15 → 3; `indexRows` corta bien la última página; `clampPlace` lleva a la página par anterior en doble página y ajusta el índice o la entrada si hay menos._
- [x] D2. En `lib/bookPlace.ts`, añadir `canGoNextPlace`, `canGoPreviousPlace`, `nextPlace` y `previousPlace`. Las entradas usan las funciones de `book.ts` sin cambiarlas. _Verif.: `bookPlace.test.ts` en las dos maquetaciones: dentro del índice; última página del índice → primera entrada; primera entrada → última página del índice (en una sola página, desde la primera cara); diario vacío → solo índice; `book.test.ts` sigue sin cambios._
- [x] D3. En `lib/bookPlace.ts`, añadir `placeAfterRemoval`, `placeLabel` y `placeAnnouncement` (índice: "Índice" o "Índice · página n de m"; entradas: lo de hoy). _Verif.: `bookPlace.test.ts`: eliminar la primera entrada → última página del índice; otra → la anterior; sin entradas → índice; etiquetas y anuncios del índice y de las entradas._
- [x] D4. Crear `lib/bookmarks.ts` con `bookmarkTabs`, `nextFreeColor`, `DEFAULT_BOOKMARK_STYLE` y `canAddBookmark`. _Verif.: `bookmarks.test.ts`: las cintas siguen el orden del libro aunque se pusieran en otro (el juego 3.º antes que el 5.º); se ignoran entradas que no están en `items`; `nextFreeColor` da el primer color libre, o el primero si están todos en uso; `canAddBookmark` es falso con 8._

## Bloque E — Hook

- [x] E1. Crear `hooks/useBookmarks.ts`: `useAsync` con un cargador estable, una copia local, y `add`/`update`/`remove` optimistas (cambian la copia, llaman al servicio, y si falla deshacen el cambio y rechazan), más `reload`. `add` usa `DEFAULT_BOOKMARK_STYLE` y `nextFreeColor`. Durante la carga o con error, `bookmarks` es `[]`. _Verif.: `useBookmarks.test.tsx` con `vi.spyOn`: carga; el cambio se ve antes de que responda el servicio; un fallo devuelve el estado anterior y rechaza; `reload` vuelve a leer._

## Bloque F — Textos y estilos

- [x] F1. En `lib/i18n/es.ts`, añadir las claves `book.index.*` y `book.bookmarks.*` del plan (2.5). _Verif.: `typecheck` e `i18n.test.ts`._
- [x] F2. Crear `features/journal/bookmarks.css` (importado como `book.css`). Incluye: el sitio reservado en el contenedor (`--bookmark-out`, `md:` a la derecha y `pt` arriba en móvil), las ranuras (`--bookmark-slot`), los tres estilos (`ribbon`, `tab` y `washi`, con fondo sólido bajo el texto), los seis colores con los tokens `*-deep` / `cocoa-soft` y texto `paper`, la pestaña "Índice" (`page`, `leather`, `cocoa`), la cola, y la animación de aparecer solo con `motion-safe`. _Verif.: `build`; revisión visual en H8._
- [x] F3. En `styles.test.ts`, comprobar `paper` sobre `sage-deep`, `rose-deep`, `orange-deep`, `blue-deep`, `gold-deep` y `cocoa-soft`, y `cocoa` sobre `page`. _Verif.: `styles.test.ts` (todos ≥ 4.5:1)._

## Bloque G — Índice en el libro

- [x] G1. Crear `IndexPage`, `IndexRow` e `IndexSpread`. La página lleva un `h2` "Índice" (con "· página n de m" a partir de la segunda) y un `nav` "Juegos del diario" con un `ol` de filas; cada nombre es un botón y los títulos largos ocupan como mucho dos líneas. La primera página lleva además "Nueva entrada", y si no hay entradas, el estado vacío. En doble página, dos páginas y el lomo. La lista hace scroll si no cabe. Todavía sin interruptor de marcapáginas. _Verif.: `IndexSpread.test.tsx`: filas en el orden recibido; reparto por páginas; estado vacío; "Nueva entrada" solo en la primera página; un `h2` por página._
- [x] G2. Cambiar `BookControls` para que reciba `canPrevious`, `canNext` y `label`, y que `JournalBook` se los calcule con `bookPlace.ts`. _Verif.: `BookControls.test.tsx` actualizado (botones inactivos en los extremos, nombres "entrada" o "página" según la maquetación)._
- [x] G3. En `JournalBook`, sustituir `position` por `place: BookPlace`. `openBook` va a `INDEX_START`. El índice se dibuja con `IndexSpread`, en lugar de `BlankSpread`, que se borra. Las flechas (botones y teclado) recorren el índice y las entradas. Eliminar la primera entrada lleva a `placeAfterRemoval`. Descartar una entrada nueva con el diario vacío vuelve al índice. `startNewEntryFor` y `openEntryFor` no cambian. _Verif.: `JournalBook.index.test.tsx`: abrir → índice; siguiente → primera entrada; anterior desde la primera → índice; las flechas del teclado en el índice; desde la Colección se llega a la entrada o a la página nueva, no al índice._
- [x] G4. Actualizar los tests existentes del libro y del diario (`JournalBook.*.test.tsx`, `JournalPage*.test.tsx`), porque al abrir se llega al índice. Si hace falta, con un helper `openToFirstEntry`. _Verif.: `npm test` en verde, sin quitar ninguna comprobación existente._
- [x] G5. Ir desde el índice: un nombre → `jumpToEntry` (un solo paso de página, o ninguno con movimiento reducido; el foco va al título de la entrada; se anuncia). "Nueva entrada" → `startNewEntry`. Con cambios sin guardar, las dos salidas pasan por `guard`. _Verif.: `JournalBook.index.test.tsx`: un juego del índice → su entrada con el foco en el `h2`; "Nueva entrada" abre la página nueva; mientras se edita, ir al índice pide confirmación (`JournalPage` con `renderView`)._
- [x] G6. Revisión visual del índice a 360 px y ≥ 1280 px: doble página y una sola página, con más de 7 entradas, títulos largos, "Nueva entrada", y el paso entre índice y entradas. _Verif.: revisión visual (usuario)._

## Bloque H — Marcapáginas

- [x] H1. `JournalPage` usa `useBookmarks()` y pasa a `JournalBook` `bookmarks`, `onAddBookmark`, `onUpdateBookmark` y `onRemoveBookmark`. `onChanged` también recarga los marcapáginas. Sin estas props, el libro no dibuja nada de marcapáginas. Si la carga falla, el libro sigue sin ellos. _Verif.: `JournalPage.test.tsx`: con `listBookmarks` fallando, el diario se usa igual y no hay `ErrorState`; los tests del libro suelto no llaman al servicio._
- [x] H2. Crear `BookmarkToggle` en cada `IndexRow`. Lleva `aria-pressed`, `aria-haspopup="dialog"`, `aria-expanded` y el nombre "Marcapáginas de {juego}". Sin marcapáginas, lo pone y abre el tooltip; con uno, abre o cierra el tooltip. En el límite (sin marcapáginas): `aria-disabled`, `aria-describedby` al aviso, y no hace nada. El índice muestra "Marcapáginas: n de 8" y el aviso del límite. _Verif.: `JournalBook.bookmarks.test.tsx`: poner uno lo muestra pulsado; con 8, el noveno interruptor está `aria-disabled`, enlazado al aviso, y pulsarlo no llama al servicio; contador._
- [x] H3. Crear `ColorSwatchGroup` (radios ocultos con muestras, nombre por color, `Check` y anillo en el elegido) y `BookmarkPopover` (`role="dialog"` no modal con título; `ChipGroup` de estilo, `ColorSwatchGroup` y "Quitar marcapáginas"). Usa `position: fixed` según el interruptor, recolocado con `scroll` y `resize`, y se abre hacia arriba si no hay sitio. Lleva `data-book-keys="off"`. Escape, un clic fuera o volver a pulsar lo cierran y el foco vuelve al interruptor; también se cierra al cambiar de lugar o cerrar el libro. _Verif.: `BookmarkPopover.test.tsx`: los nombres accesibles de los 3 estilos y los 6 colores, y el elegido marcado; cambiar llama a `onUpdate`; Escape y clic fuera cierran y devuelven el foco; "Quitar" llama a `onRemove`, cierra y devuelve el foco._
- [x] H4. El manejador de teclado del libro ignora las teclas que vienen de un `input` o de `[data-book-keys="off"]`. _Verif.: `JournalBook.bookmarks.test.tsx`: las flechas sobre los radios del tooltip cambian el color y no pasan página._
- [x] H5. Crear `BookmarkRail` con el libro abierto. Es un `nav` "Marcapáginas" con la pestaña "Índice" y las cintas en el orden de `bookmarkTabs`. Cada cinta lleva el título truncado, `title` con el título completo, el nombre "Ir a {juego}" y `aria-current` en la actual. Pulsar una cinta → `jumpToEntry`, con el foco que se queda en la cinta. La pestaña "Índice" → `jumpToIndex`. Con cambios sin guardar, las dos pasan por `guard`. En el DOM, después de los botones de la esquina y antes de `BookControls`. _Verif.: `JournalBook.bookmarks.test.tsx`: orden de las cintas al ponerlas en otro orden; cinta → entrada con `aria-current`; pulsar la de la entrada actual no hace nada; pestaña "Índice" → índice con `aria-current`; con cambios sin guardar pide confirmación; los cambios de estilo y color se ven en la cinta._
- [x] H6. Crear `BookmarkTail` (`aria-hidden`, sin eventos de puntero) en la entrada de un juego marcado, en lectura y en edición, a la altura de su cinta y dentro del relleno de la página. No aparece en la página nueva ni en el índice. _Verif.: `JournalBook.bookmarks.test.tsx`: aparece en lectura y al editar, no en la página nueva ni en el índice, y es `aria-hidden`._
- [x] H7. Con el libro cerrado, poner un `BookmarkRail` junto a la portada, sin pestaña "Índice". Pulsar una cinta → `openOnEntry`: libro abierto, sin animar la portada, en esa entrada y con el foco en su `h2`. Errores de `onAdd`/`onUpdate`/`onRemove` → `notices.fail(t('book.bookmarks.error'))`. _Verif.: `JournalBook.bookmarks.test.tsx`: una cinta en la portada abre en la entrada con el foco en el título; un servicio que falla muestra el aviso y la cinta vuelve a como estaba._
- [x] H8. Persistencia y eliminación de punta a punta. _Verif.: `JournalPage.test.tsx` y `JournalPage.removal.test.tsx` con `useFastServices()`: un marcapáginas con estilo y color sobrevive a volver a montar la página; eliminar la entrada marcada quita su cinta y "Deshacer" la devuelve sin cinta; "Restaurar datos de ejemplo" los borra._
- [x] H9. Revisión visual de los marcapáginas en ≥ 1280 px: 8 cintas y la pestaña "Índice" sin tapar los botones de la esquina; los 3 estilos y los 6 colores; la cola sin tapar texto, en lectura y en edición; el tooltip junto al icono, también en las últimas filas; las cintas en la portada cerrada; con movimiento reducido no hay animaciones. _Verif.: revisión visual (usuario)._
- [x] H10. Primera iteración en móvil (360 px): las cintas arriba, con la cola en el relleno superior. Ajustar con el usuario lo que haga falta dentro del alcance (tamaños, título visible o solo el color) y decidir si "Nueva entrada" se queda en el índice o solo el lápiz flotante. _Verif.: revisión visual y decisión del usuario; si cambia algo de la spec, se anota en ella._

## Bloque I — Verificación

- [x] I1. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y `npx prettier --check .` en verde. _Verif.: salida de los comandos._
- [x] I2. Revisión de cobertura: cada criterio de aceptación 1-21 de la spec tiene un test o una comprobación manual (ver la tabla al final). _Verif.: revisión de la tabla contra los tests._
- [x] I3. Búsquedas de control: ningún componente importa `services/mock` ni toca `localStorage`; `BOOKMARK_LIMIT` es la única fuente del máximo; sin textos de interfaz fuera de `lib/i18n/es.ts`; sin dependencias nuevas (`package.json`, `package-lock.json`); retirar las claves de i18n y los componentes que ya no se usen (`BlankSpread`). _Verif.: `grep` y revisión del diff._
- [x] I4. Checklist de accesibilidad: teclado completo (portada → cinta; índice → interruptor → tooltip → radios → "Quitar"; cintas y pestaña "Índice"); el lector anuncia el índice, el estado de los interruptores, el aviso del límite, la cinta actual y los cambios de página; el color nunca es el único indicador; foco visible; `prefers-reduced-motion`; zoom al 200 % (la lista del índice hace scroll). _Verif.: manual (usuario)._
- [x] I5. Revisión responsive a 360 / 768 / 1280 px: sin scroll horizontal; entre `md` y `lg`, el sitio reservado a la derecha no rompe el libro; las cintas de arriba en móvil. _Verif.: manual (usuario)._
- [x] I6. Documentación: revisar que `data-model.md`, `architecture.md` y ADR-002 coincidan con lo implementado; actualizar `prd.md` (5.1: índice y marcapáginas en el diario); proponer al usuario los cambios de `CLAUDE.md` (feature 007 implementada; el libro abre en el índice; `BookPlace`; `BookmarkService` y el campo de la instantánea; `useBookmarks` optimista; tooltip con `position: fixed` y `data-book-keys`; `bookmarks.css`); marcar spec, plan y tareas con su estado final (con `/sdd-verify`). _Verif.: revisión de los documentos y aprobación del usuario para `CLAUDE.md`._

## Cobertura de los criterios de aceptación

| Criterio                                                     | Tareas           |
| ------------------------------------------------------------ | ---------------- |
| 1 Abrir → índice; siguiente/anterior entre índice y entradas | D2, G3           |
| 2 Solo juegos con entrada, en el orden del libro             | G1, G3           |
| 3 Índice en varias páginas                                   | D1, G1, G6       |
| 4 Del índice a la entrada                                    | G5               |
| 5 "Nueva entrada" en el índice                               | G1, G5, H10      |
| 6 Poner un marcapáginas: cinta y tooltip                     | D4, E1, H2, H5   |
| 7 Estilo y color en el tooltip; cerrar y foco                | H3, H5, H6       |
| 8 "Quitar" inmediato                                         | H3               |
| 9 Orden del índice                                           | D4, H5           |
| 10 Límite de 8 (interfaz y servicio), "8 de 8"               | C1, D4, H2       |
| 11 Cinta → entrada, `aria-current`                           | H5               |
| 12 Pestaña "Índice"                                          | H5               |
| 13 Cintas con el libro cerrado                               | H7               |
| 14 Cola dentro de la entrada                                 | H6, H9           |
| 15 Persistencia y "Restaurar datos de ejemplo"               | B2, C2, H8       |
| 16 Eliminar quita el marcapáginas; deshacer no lo devuelve   | B3, C2, H8       |
| 17 Cambios sin guardar piden confirmación                    | G5, H5           |
| 18 Destinos desde la Colección no pasan por el índice        | G3               |
| 19 Teclado, nombres accesibles, contraste                    | F3, H3, H4, I4   |
| 20 Comandos y tests de la lógica y del servicio              | B–E, I1          |
| 21 Revisión visual e iteración móvil                         | G6, H9, H10, I5  |
