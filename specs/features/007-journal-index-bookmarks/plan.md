# 007 — Índice del diario y marcapáginas · Plan

- **Estado:** Implementado

## 1. Enfoque

Construir de lo puro a lo visual, como en las features anteriores. Hay dos partes casi independientes que se juntan al final:

- **El índice** solo cambia la navegación del libro. Lo delicado es meter páginas **antes** de la primera entrada sin reescribir `lib/book.ts`, que está muy probado. Las funciones actuales, que solo conocen entradas, se quedan como están, y una capa nueva (`BookPlace`: "índice, página n" o "entrada, posición") las envuelve.
- **Los marcapáginas** son datos nuevos: contrato, servicio, persistencia en el mock, un hook con actualización optimista, y después la parte visual (cintas en el borde, cola dentro de la página y tooltip).

Orden de construcción:

1. **Contratos y servicio:** `Bookmark` en `packages/contracts`, `BookmarkService` con su mock, persistencia en la instantánea y limpieza al eliminar entradas o juegos.
2. **Lógica pura (`lib/`):** lugares del libro con índice (`bookPlace.ts`), reparto del índice en páginas y orden y color de los marcapáginas (`bookmarks.ts`).
3. **Hooks:** `useBookmarks` (carga y escritura optimista).
4. **Textos** (`es.ts`) y **estilos** (`bookmarks.css`, pares de contraste en `styles.test.ts`).
5. **Índice en el libro:** `IndexSpread`, `BookControls` con lugares, y `JournalBook` abriendo en el índice. Sin marcapáginas todavía. Aquí se actualizan los tests existentes del libro.
6. **Marcapáginas:** interruptor de la fila y tooltip, cintas en el borde (`BookmarkRail`), cola en la página (`BookmarkTail`) y cintas con el libro cerrado.
7. **Documentación y verificación final.**

Sin dependencias nuevas.

## 2. Cambios por área

### 2.1 Contratos (`packages/contracts/src/bookmark.ts`, nuevo)

```ts
export const BOOKMARK_STYLES = ['ribbon', 'tab', 'washi'] as const;
export type BookmarkStyle = (typeof BOOKMARK_STYLES)[number];

export const BOOKMARK_COLORS = ['sage', 'rose', 'orange', 'blue', 'gold', 'cocoa'] as const;
export type BookmarkColor = (typeof BOOKMARK_COLORS)[number];

/** At most this many bookmarks at once (spec 007: 8 to start with, maybe 10 later). */
export const BOOKMARK_LIMIT = 8;

export interface BookmarkLook {
  style: BookmarkStyle;
  color: BookmarkColor;
}

/** A bookmark on an entry: one per entry at most. Its place among the others is the book's order. */
export interface Bookmark extends BookmarkLook {
  entryId: string;
  userId: string;
  createdAt: string; // ISO
}
```

- La clave es `entryId` (un marcapáginas por entrada), así que **no lleva `id` propio**.
- `BOOKMARK_LIMIT` vive en contracts porque lo comparten la interfaz y el servicio (y mañana la API). Es la única constante que hay que tocar para pasar a 10.
- El orden **no se guarda**: siempre sale del libro (RF-10).

### 2.2 Servicios

**`services/types.ts`**: nueva interfaz y `Services.bookmarks`:

```ts
export interface BookmarkService {
  /** The bookmarks whose entry still exists, in no particular order. */
  listBookmarks(): Promise<Bookmark[]>;
  /**
   * Puts a bookmark on an entry. Raises `not_found` for an unknown entry, `duplicate_bookmark` when
   * it already has one, `bookmark_limit` with BOOKMARK_LIMIT bookmarks, and `invalid` for an
   * unknown style or colour.
   */
  addBookmark(entryId: string, look: BookmarkLook): Promise<Bookmark>;
  /** Changes the style and colour. `not_found` when the entry has no bookmark; `invalid` as above. */
  updateBookmark(entryId: string, look: BookmarkLook): Promise<Bookmark>;
  /** Removes it. `not_found` when the entry has no bookmark. */
  removeBookmark(entryId: string): Promise<void>;
}
```

**`services/errors.ts`**: `ServiceErrorCode` gana `'duplicate_bookmark' | 'bookmark_limit'`.

**`services/mock/store.ts`**:

- `Snapshot.bookmarks?: Bookmark[]`, un campo **opcional** que **no sube la versión** (ADR-002, actualización 007). `parseSnapshot` lo valida con `isBookmark` (cadenas, estilo y color dentro de sus listas). Si el campo existe y no es válido, la instantánea se trata como ilegible.
- `bookmarks()` devuelve solo los de entradas que existen (RF-15, caso "datos antiguos"). `save()` guarda esa misma lista filtrada.
- `addBookmark`, `replaceBookmark` y `removeBookmark`.
- `removeEntry` y `removeGame` quitan el marcapáginas de la entrada **en la misma escritura** (un solo `save`). El marcapáginas **no** va a la papelera, así que `restoreEntry` y `restoreGame` devuelven la entrada sin él (RF-16).
- `reset()` vacía los marcapáginas.

**`services/mock/index.ts`**: implementa `bookmarks` con `perform` y `structuredClone`, como el resto. Comprueba que la entrada exista, que no esté duplicada, el límite (`store.bookmarks().length >= BOOKMARK_LIMIT`) y que estilo y color sean válidos.

**`hooks/useJournalActions`** no cambia. Los marcapáginas tienen su propio hook (§2.4).

### 2.3 Lógica pura (`apps/web/src/lib/`)

**`bookPlace.ts`** (nuevo, con tests): el libro con índice.

```ts
export type BookPlace =
  | { at: 'index'; page: number } // page 0-based; in a spread, always the left (even) page
  | { at: 'entry'; position: BookPosition };

export const INDEX_ROWS_PER_PAGE = 7;
export const INDEX_START: BookPlace = { at: 'index', page: 0 };

export function indexPageCount(rows: number): number; // ≥ 1: an empty journal still has its index
export function indexRows<T>(items: readonly T[], page: number): T[];
export function clampPlace(place: BookPlace, layout: BookLayout, rows: number, total: number): BookPlace;
export function canGoNextPlace(place, layout, rows, total): boolean;
export function canGoPreviousPlace(place, layout, rows, total): boolean;
export function nextPlace(place, layout, rows, total): BookPlace;
export function previousPlace(place, layout, rows, total): BookPlace;
/** Where the book goes after a removal: the previous entry, or the last page of the index when the first entry went. */
export function placeAfterRemoval(removedIndex: number, remaining: number, layout: BookLayout): BookPlace;
export function placeLabel(place, layout, rows, total, isNew?): string; // "Índice" / "Índice · página 1 de 2" / lo de hoy
export function placeAnnouncement(place, layout, rows, total, title, isNew?): string;
```

- `rows` es el número de juegos del índice (`items.length`), y `total` el de entradas del libro (más la página nueva mientras se escribe), como hoy.
- En **doble página** cada paso del índice muestra dos páginas (izquierda `page`, derecha `page + 1`). Con una sola página, una. Al cambiar de maquetación, `clampPlace` lleva la página a la par anterior.
- Desde la última página del índice, "siguiente" va a `{ entryIndex: 0, side: 'first' }`. Desde la primera entrada (primera cara), "anterior" va a la última página del índice. Dentro de las entradas, las funciones de `book.ts` actuales, sin cambios.
- `INDEX_ROWS_PER_PAGE = 7` cabe en la altura mínima del libro (`28rem`). Si una página se queda corta (zoom, fuentes grandes), su lista hace scroll dentro de la página, como ya hacen las páginas del libro (riesgo en §7).

**`bookmarks.ts`** (nuevo, con tests):

```ts
export interface BookmarkTab { bookmark: Bookmark; item: JournalItem; entryIndex: number }
/** The bookmarks in the book's order, without those whose entry is not in `items`. */
export function bookmarkTabs(items: readonly JournalItem[], bookmarks: readonly Bookmark[]): BookmarkTab[];
/** The first colour of BOOKMARK_COLORS not in use; the first one when all are taken. */
export function nextFreeColor(bookmarks: readonly Bookmark[]): BookmarkColor;
export const DEFAULT_BOOKMARK_STYLE: BookmarkStyle = 'ribbon';
export function canAddBookmark(bookmarks: readonly Bookmark[]): boolean;
```

### 2.4 Hooks

**`useBookmarks()`** (nuevo, con tests): `useAsync(loadBookmarks)` más una copia local para escribir de forma **optimista**:

```ts
{
  status: 'loading' | 'success' | 'error';
  bookmarks: Bookmark[];            // [] while loading or on error
  add(entryId: string): Promise<void>;   // look = { DEFAULT_BOOKMARK_STYLE, nextFreeColor(...) }
  update(entryId: string, look: BookmarkLook): Promise<void>;
  remove(entryId: string): Promise<void>;
  reload(): Promise<void>;
}
```

- Cada escritura cambia primero la copia local (las cintas responden al momento, sin los 250 ms del mock), llama al servicio y, si falla, **deshace el cambio local** y rechaza la promesa. El libro muestra entonces el aviso de error (§2.6).
- `JournalPage` lo usa y pasa `bookmarks` y las tres acciones a `JournalBook`. Su `onChanged` (tras guardar, eliminar o restaurar) también llama a `bookmarks.reload()`, porque eliminar una entrada se lleva su marcapáginas.
- Si la carga **falla**, el libro funciona sin marcapáginas: el índice no muestra los interruptores y el borde solo tiene la pestaña "Índice". No hay `ErrorState`, porque no se bloquea el diario por un adorno.
- `JournalBook` recibe los marcapáginas **por props** (`bookmarks?`, `onAddBookmark?`…). Sin ellas no dibuja nada de marcapáginas, así que los tests del libro suelto no llaman al servicio.

### 2.5 Textos (`lib/i18n/es.ts`)

Claves nuevas en `book.index.*` y `book.bookmarks.*`:

| Clave                                   | Texto                                                                   |
| --------------------------------------- | ----------------------------------------------------------------------- |
| `book.index.title`                      | Índice                                                                  |
| `book.index.listLabel`                  | Juegos del diario                                                       |
| `book.index.page`                       | Índice · página {page} de {total}                                       |
| `book.index.empty`                      | Aún no hay entradas. Empieza la primera.                                |
| `book.index.newEntry`                   | Nueva entrada                                                           |
| `book.index.goTo`                       | Ir a la entrada de {title} (si el nombre visible no basta)              |
| `book.bookmarks.count`                  | Marcapáginas: {n} de {max}                                              |
| `book.bookmarks.limit`                  | Puedes tener hasta {max} marcapáginas; quita uno para añadir otro.      |
| `book.bookmarks.toggle`                 | Marcapáginas de {title}                                                 |
| `book.bookmarks.railLabel`              | Marcapáginas                                                            |
| `book.bookmarks.goTo`                   | Ir a {title}                                                            |
| `book.bookmarks.indexTab`               | Índice                                                                  |
| `book.bookmarks.dialogTitle`            | Marcapáginas de {title}                                                 |
| `book.bookmarks.style` / `.color`       | Estilo / Color                                                          |
| `book.bookmarks.styles.ribbon/tab/washi` | Cinta de tela / Pestaña de papel / Washi tape                          |
| `book.bookmarks.colors.*`               | Salvia / Rosa / Naranja / Azul / Mostaza / Cacao                        |
| `book.bookmarks.remove`                 | Quitar marcapáginas                                                     |
| `book.bookmarks.error`                  | No se pudo guardar el marcapáginas. Inténtalo de nuevo.                 |

### 2.6 Componentes del libro (`features/journal/`)

**Índice**

- **`IndexSpread`** (nuevo): una o dos `IndexPage` sobre `book-sheet`, con el lomo en doble página. **Sustituye a `BlankSpread`**: un diario vacío muestra el índice con su estado vacío y "Nueva entrada" (caso límite de la spec). `BlankSpread` se borra.
- **`IndexPage`** (nuevo): `h2` "Índice" (en las páginas siguientes, el mismo título con "· página n de m" en pequeño). Después, `nav` con `aria-label` "Juegos del diario" y un `ol` con las filas de esa página. En la primera página van además el contador "Marcapáginas: n de 8", el aviso del límite cuando se alcanza y el botón "Nueva entrada" (`buttonStyles('secondary')`).
- **`IndexRow`** (nuevo): el **nombre del juego** es un `button` de ancho completo (pasa por `guard` y va a la entrada) y, a la derecha, el **`BookmarkToggle`**. Un título largo pasa a dos líneas (`line-clamp-2`).

**Navegación (`JournalBook`)**

- El estado `position` pasa a ser `place: BookPlace`. Las ramas de entrada usan `place.position` y las funciones de `book.ts` actuales, y las nuevas transiciones usan `bookPlace.ts`.
- `openBook` lleva a `INDEX_START`. `startNewEntryFor` y `openEntryFor` siguen yendo a la página nueva o a la entrada (RF-18). `confirmRemove` usa `placeAfterRemoval`. Descartar una entrada nueva con el diario vacío vuelve al índice.
- **`jumpToEntry(entryIndex, { focus })`**: no hace nada si algo se mueve o ya se está en esa entrada. Si se está escribiendo o editando, pasa por `guard`. Hace **un solo** paso de página (`next` si la entrada va después, `previous` si va antes; ninguno con movimiento reducido) y lo anuncia. Desde una **fila del índice**, el foco va al título de la entrada (`headingFocus`), porque la fila desaparece. Desde una **cinta**, el foco **se queda en la cinta**, como con las flechas.
- **`jumpToIndex()`** (pestaña "Índice"): lo mismo, pero hacia `INDEX_START`.
- **Teclado:** las flechas siguen pasando página en lectura, también en el índice. El manejador ignora las teclas que vengan de un `input` o de dentro del tooltip (`closest('[data-book-keys="off"]')`), porque los radios del tooltip usan las flechas.
- **`BookControls`** pasa a recibir `canPrevious`, `canNext` y `label` calculados con `bookPlace.ts`, en vez de calcularlos con la posición. Los nombres de los botones siguen siendo "entrada" o "página" según la maquetación.
- Los botones de la esquina (cerrar, lápiz, papelera) no cambian. En el índice solo está "cerrar".

**Marcapáginas**

- **`BookmarkToggle`** (nuevo): botón de icono (`Bookmark` / `BookmarkCheck` de lucide, con el color del marcapáginas si existe) con `aria-pressed`, `aria-haspopup="dialog"`, `aria-expanded` y el nombre "Marcapáginas de {juego}". Sin marcapáginas, lo pone (`onAdd`) y abre el tooltip. Con marcapáginas, solo abre o cierra el tooltip. En el límite, sin marcapáginas: `aria-disabled="true"` (sigue enfocable), `aria-describedby` apunta al aviso del límite, y pulsarlo no hace nada.
- **`BookmarkPopover`** (nuevo): `role="dialog"` **no modal**, con `aria-labelledby` en su título. Va en el DOM **justo después del interruptor** (el orden de tabulación es natural), pero con `position: fixed` y coordenadas sacadas de `getBoundingClientRect()` del interruptor. Así no lo recorta el `overflow: hidden` de la página. Se recolocan con `scroll` y `resize`, y se abre hacia arriba si abajo no hay sitio. Contiene:
  - `ChipGroup` "Estilo" con los 3 estilos (reutilizado tal cual);
  - **`ColorSwatchGroup`** (nuevo, en `features/journal/`): radios nativos ocultos con muestras redondas, nombre accesible por color, el seleccionado marcado con un `Check` y un anillo (el color no es el único indicador) y `title` con el nombre;
  - botón "Quitar marcapáginas" (icono `Trash2`, estilo secundario).

  Al abrirse, el foco va al estilo elegido. Se cierra con Escape, con un clic fuera, al volver a pulsar el interruptor o al cambiar de lugar o cerrar el libro, y el foco vuelve al interruptor (patrón de `GameMenu`). "Quitar" quita, cierra y deja el foco en el interruptor. Cada cambio llama a `onUpdate` al momento. Lleva `data-book-keys="off"`.
- **`BookmarkRail`** (nuevo): `nav` con `aria-label` "Marcapáginas" y un `ol`: primero la pestaña **"Índice"** (solo con el libro abierto) y después un `BookmarkTabButton` por marcapáginas, en el orden de `bookmarkTabs`. Cada cinta es un `button` con nombre "Ir a {juego}", `title` con el título completo y `aria-current="page"` en la de la entrada que se ve (la pestaña "Índice", en el índice). El título visible es `text-xs`, truncado con elipsis. Va en el DOM **después** de los botones de la esquina y **antes** de `BookControls`.
- **`BookmarkTail`** (nuevo, `aria-hidden`, `pointer-events: none`): la cola de la cinta dentro de la página de la entrada marcada (lectura y edición; no en la página nueva ni en el índice). Se dibuja en el contenedor `relative` del libro, a la altura de su cinta, y entra unos `1.25rem` en la página: **dentro del relleno de la página**, sin tapar texto. Las cintas empiezan **por debajo** de los botones de la esquina, así que la cola tampoco los tapa.
- **Libro cerrado:** la portada va en un contenedor `relative` con su `BookmarkRail` (sin pestaña "Índice"). Pulsar una cinta llama a **`openOnEntry(entryIndex)`**, que hace lo mismo que `openEntryFor`: libro abierto, sin animar la portada, posición en la entrada y foco en su título (RF-12).
- **Errores:** si `onAdd`, `onUpdate` u `onRemove` fallan, `JournalBook` muestra `notices.fail(t('book.bookmarks.error'))` en su `UndoNotice` (el aviso único de la vista, regla de la 005). El hook ya ha deshecho el cambio local.

### 2.7 Maquetación y estilos (`features/journal/bookmarks.css`, nuevo; `styles.css`)

- **Escritorio (`md` en adelante):** el contenedor del libro reserva a la derecha el sitio de las cintas (`md:pr-[var(--bookmark-out)]`, `--bookmark-out: 7rem`, ensanchado desde `5.5rem` tras la revisión visual), así que nada sobresale de la página ni crea scroll horizontal. Las cintas se colocan en la ranura `--bookmark-slot: i` (pestaña "Índice" = 0), a `top: calc(4rem + i * 2.5rem)`, con `2.25rem` de alto. Nueve ranuras ocupan `26.5rem`, que cabe en la altura mínima del libro (`28rem`). Las cintas empiezan `--bookmark-tuck` (`0.5rem`) por debajo del borde del libro: las inactivas quedan bajo él (el libro va en `.book-frame`, con `z-index: 1`) y la de la página actual, encima (`z-index: 2`), unida a su cola, que cubre el borde. El título visible se corta a 12 caracteres con "…" (`bookmarkLabel`, en `lib/bookmarks.ts`); el recorte por CSS queda de respaldo.
- **Móvil (menos de `md`):** las cintas salen por el **borde superior**, de izquierda a derecha en el mismo orden. El contenedor reserva `pt-9`, y cada cinta es `flex-1 min-w-0` con el título truncado (con muchas, solo se ve el principio o el color). La cola dentro de la página es un trozo vertical corto en el relleno superior. Tras la revisión visual: como mucho 6 pestañas contando "Índice" (`railTabs` y `PHONE_RAIL_TABS`, en `lib/bookmarks.ts`), decidido con `useMediaQuery(WIDE_SCREEN_QUERY)` (`min-width: 48rem`, el `md` del CSS); en escritorio, todas (RF-14). Cada cinta mide como mucho `--bookmark-max` (`6rem`) y se alinean a la izquierda, y la cola mide `0.65rem`, para no llegar a los botones de la esquina (a `0.75rem` del borde).
- **Estilos** (`.bookmark--ribbon`, `--tab`, `--washi`), todos con fondo sólido bajo el texto:
  - **cinta de tela:** extremo en "V" (`clip-path`) y un brillo suave;
  - **pestaña de papel:** extremo redondeado y una sombra de pliegue;
  - **washi tape:** extremos dentados (`clip-path`) y rayas translúcidas **solo en la cola**, nunca bajo el texto.
- **Colores** (`.bookmark--sage` …), fondo y texto con tokens existentes: `sage-deep`, `rose-deep`, `orange-deep`, `blue-deep`, `gold-deep` y `cocoa-soft`, con texto `paper`. **No hacen falta tokens nuevos.** La pestaña "Índice" es distinta: fondo `page`, borde `leather`, texto `cocoa` e icono `BookOpen`.
- **Movimiento:** la cinta aparece con un desplazamiento corto (`motion-safe:`) y el salto usa el paso de página que ya existe. Con movimiento reducido no hay ninguna animación.

## 3. Decisiones técnicas

| Decisión | Justificación | Alternativa descartada |
| --- | --- | --- |
| **`BookPlace` envuelve a `BookPosition`** en vez de cambiarla | `book.ts` y sus tests no cambian; el índice es una capa nueva bien acotada | Índices negativos en `entryIndex`: ilegible y rompe `clampPosition`, etiquetas y anuncios |
| **Filas por página fijas (7)** | Lógica pura y testeable; la altura del libro ya está acotada (`28–42rem`) | Medir la altura con `ResizeObserver` y repartir: más complejo y cambia el reparto al redimensionar |
| **`entryId` como clave del marcapáginas** | La spec fija uno por entrada; no hace falta otro id | `id` propio + `entryId`: un dato más sin uso |
| **Orden no guardado** | Siempre es el del libro (RF-10); no hay nada que reordenar | Guardar un `order`: se desincroniza al crear o eliminar entradas |
| **`BOOKMARK_LIMIT` en contracts** | Lo comparten la interfaz, el servicio y la futura API | Dos constantes (web y servicio) que pueden divergir |
| **El color inicial lo elige la interfaz** (`nextFreeColor`) y se envía al servicio | El servicio solo valida; la regla es de presentación | Que el servicio elija el color: mezcla presentación con datos |
| **Escritura optimista en `useBookmarks`** | Cambiar color o estilo debe verse al momento; con fallo se deshace y se avisa | Esperar al servicio (250 ms en el mock) en cada clic |
| **Marcapáginas por props en `JournalBook`**, cargados en `JournalPage` | Como entradas y juegos; el libro suelto sigue sin servicios en sus tests | Que `JournalBook` cargue sus marcapáginas: los tests del libro tendrían cargas tardías |
| **Si los marcapáginas no cargan, el libro sigue sin ellos** | No se bloquea el diario por un adorno | `ErrorState` en toda la vista |
| **Tooltip con `position: fixed` en el sitio del DOM** | No lo recorta la página y el orden de tabulación es el natural | Portal a `body` (rompe el orden de tabulación); panel dentro de la página (se recorta en las últimas filas); API `popover` + anchor positioning (soporte desigual) |
| **Radios nativos para estilo y color** (`ChipGroup` + `ColorSwatchGroup`) | Teclado y anuncios gratis, mismo patrón que la Colección | Botones con `aria-pressed`: más código para lo mismo |
| **Interruptor en el límite con `aria-disabled`**, no `disabled` | Sigue enfocable y explica por qué (`aria-describedby`) | `disabled`: el lector de pantalla no llega a la explicación |
| **Cintas como `button`, no enlaces** | La posición del libro no vive en la URL | Enlaces con `?entry=`: cambia cómo se abre el diario, fuera del alcance |
| **La cola en el relleno de la página, cintas por debajo de los botones** | Cumple "no tapa texto ni controles" sin tocar las páginas de entrada | Margen derecho extra en todas las páginas: cambia la maquetación de 002 y 003 |
| **`IndexSpread` sustituye a `BlankSpread`** | El diario vacío ya tiene página (el índice con su estado vacío) | Mantener las dos vistas vacías |
| **Tokens de color existentes** | Contraste ya conocido con `paper`; no crece la paleta | Seis tokens nuevos de marcapáginas |

## 4. Dependencias nuevas

Ninguna. Tooltip, posicionamiento, muestras de color y formas de las cintas se hacen con React, CSS (`clip-path`, gradientes) y `lucide-react`, que ya está instalado.

## 5. Impacto en documentos base

- **`data-model.md`**: al aprobar el plan se completa la tabla `Bookmark` con la forma final (`entryId`, `userId`, `style`, `color`, `createdAt`; sin `id` propio) y los valores de `BookmarkStyle` y `BookmarkColor`.
- **`architecture.md` §3.8** y **ADR-002** (actualización 007): ya actualizados al aprobar la spec. Se revisa que digan `BookmarkService` con `listBookmarks/addBookmark/updateBookmark/removeBookmark` y el campo `bookmarks` de la instantánea.
- Al verificar: `CLAUDE.md` (índice y `BookPlace`, `useBookmarks`, `BookmarkService`, `bookmarks.css`, tooltip, el libro abre en el índice) y `prd.md` (5.1, Journal).
- No hace falta ADR nuevo.

## 6. Estrategia de verificación

**Tests automáticos**

| Archivo | Qué cubre | Criterios |
| --- | --- | --- |
| `lib/bookPlace.test.ts` | Páginas del índice (0, 1, 7, 8, 15 filas); siguiente y anterior entre el índice y las entradas en las dos maquetaciones; `clampPlace` al cambiar de maquetación; `placeAfterRemoval` (la primera entrada → índice); etiquetas y anuncios | 1, 3 |
| `lib/bookmarks.test.ts` | `bookmarkTabs` en el orden del libro aunque se pusieran en otro orden; ignora entradas que no están; `nextFreeColor` (libres, todos usados); `canAddBookmark` | 6, 9, 10 |
| `services/services.bookmarks.test.ts` | Poner, cambiar y quitar; `not_found`, `duplicate_bookmark`, `bookmark_limit` con 8 e `invalid`; eliminar una entrada o un juego quita su marcapáginas y restaurar no lo devuelve; `resetSampleData` los borra | 10, 15, 16 |
| `services/mock/store.test.ts` (ampliado) | El campo se guarda y se relee; sin campo = ninguno; campo inválido → instantánea ilegible; marcapáginas de entradas inexistentes ignorados | 15 |
| `hooks/useBookmarks.test.tsx` | Carga; escritura optimista; fallo → vuelve al estado anterior y rechaza; `reload` | 6-8 |
| `features/journal/IndexSpread.test.tsx` | Lista solo juegos con entrada en el orden del libro; reparto por páginas; estado vacío; contador; "Nueva entrada" | 2, 3, 5 |
| `features/journal/BookmarkPopover.test.tsx` | Estilo y color con radios (nombres accesibles, elegido marcado); Escape y clic fuera cierran y devuelven el foco; "Quitar" | 7, 8, 19 |
| `features/journal/JournalBook.index.test.tsx` | Abrir → índice; siguiente → primera entrada; anterior desde la primera → índice; un juego del índice → su entrada con el foco en el título; "Nueva entrada"; destinos de la Colección no pasan por el índice; con cambios sin guardar, ir al índice o a otra entrada pide confirmación | 1, 4, 5, 17, 18 |
| `features/journal/JournalBook.bookmarks.test.tsx` | Interruptor → cinta con el título y tooltip abierto; orden de las cintas; límite (`aria-disabled` y aviso); cinta → entrada con `aria-current`; pestaña "Índice"; libro cerrado → cinta abre en la entrada con el foco en el título; cola `aria-hidden` en lectura y edición, no en la página nueva ni en el índice; fallo del servicio → aviso de error y estado anterior | 6-14, 17, 19 |
| `JournalPage.test.tsx` / `JournalPage.removal.test.tsx` (ampliados) | Persistencia tras volver a montar con `useFastServices()`; eliminar una entrada marcada quita su cinta y deshacer no la devuelve | 15, 16 |
| `styles.test.ts` (ampliado) | `paper` sobre los seis colores y `cocoa` sobre `page` (pestaña "Índice") ≥ 4.5:1 | 19 |
| Tests del libro existentes (`JournalBook.*`, `BookControls`) | Se actualizan: al abrir se llega al índice (un "siguiente" más para llegar a la primera entrada) y `BookControls` con sus props nuevas | 1, 20 |

Los tests de vistas usan `renderRoutes` / `renderApp` y `useFastServices()` los que escriben. El objeto `services` global se restaura con `services.sandbox.resetSampleData()`.

**Comprobaciones finales:** `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npx prettier --check .` (criterio 20).

**Checklist manual (usuario)**, criterio 21:

- índice en doble página y en una sola, y con más de 7 entradas;
- tooltip junto al icono, también en las últimas filas (se abre hacia arriba);
- 8 cintas y la pestaña "Índice" en ≥ 1280 px, sin tapar los botones de la esquina;
- la cola dentro de la página en lectura y en edición, sin tapar texto;
- cintas en la portada cerrada;
- los tres estilos y los seis colores;
- 360 px con las cintas arriba (**iterar**);
- "Nueva entrada" en el índice (**decidir si se queda**);
- foco visible, sin scroll horizontal, y movimiento reducido.

## 7. Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Abrir en el índice rompe muchos tests del libro (asumen que al abrir se ve la primera entrada) | Se hace en un bloque propio, antes de los marcapáginas, actualizando los tests con un helper (`openToFirstEntry`); `startsOnEntry` no cambia |
| El sitio reservado a la derecha (`7rem`) estrecha el libro entre `md` y `lg` y pasa a una sola página antes | Aceptable (la maquetación se decide por el ancho del contenedor); si molesta, se reduce `--bookmark-out` o el título visible en la iteración visual |
| 7 filas no caben con zoom o fuentes grandes | La lista del índice hace scroll dentro de su página; el reparto se puede ajustar con una constante |
| Un ancestro con `transform` rompería el `position: fixed` del tooltip | Ninguno de los ancestros del índice lo tiene (las animaciones son capas aparte); el tooltip se cierra al cambiar de lugar o al animar; comprobado en el checklist |
| Las flechas en los radios del tooltip pasan página | El manejador del libro ignora eventos de `input` y de `[data-book-keys="off"]`; test específico |
| Varios cambios de color seguidos llegan desordenados al servicio | El mock los atiende en orden (mismo retraso); la copia local siempre muestra el último elegido; con un fallo se recarga desde el servicio |
| En móvil 9 cintas en una fila no dejan ver los títulos | Provisional por decisión del usuario (RF-14); se itera tras la primera versión |
| La cola dentro de la página choca con contenido en alguna maquetación (p. ej. la primera página con una sola página y `clearOfButtons`) | Las cintas empiezan por debajo de los botones (`4rem`) y la cola no sale del relleno; revisión visual en las dos maquetaciones |
| Restaurar entradas y luego poner marcapáginas deja datos huérfanos | No hay huérfanos: el marcapáginas se borra con la entrada en la misma escritura, y los de entradas inexistentes se ignoran al leer |
