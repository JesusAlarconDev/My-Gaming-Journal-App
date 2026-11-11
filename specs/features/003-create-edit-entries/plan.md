# 003 — Crear y editar entradas del diario · Plan

- **Estado:** Implementado

## 1. Enfoque

Construir de abajo arriba y de lo puro a lo visual, para poder verificar cada capa antes de añadir la siguiente. El libro de la 002 sigue funcionando en lectura durante todo el proceso; la escritura se añade como un **modo** del mismo libro.

1. Contratos, utilidades puras (`lib/`) y su lógica: texto normalizado, borrador de entrada y validación, buscador de juegos, orden cronológico y ampliación de la navegación del libro.
2. Servicios: escritura, almacenamiento en `localStorage` dentro del mock, errores, servicio de datos de ejemplo; catálogo ampliado con carátulas.
3. Hooks: recarga sin parpadeo, acciones de escritura, estado del modo de escritura, aviso de cambios sin guardar.
4. Textos y estilos.
5. Lectura: orden cronológico, apertura en la primera entrada y bloque de fechas y tiempo jugado (RF-16).
6. Piezas de formulario accesibles: campos, estrellas como grupo de opciones, selector de estado, buscador de juegos (combobox) y diálogo de confirmación.
7. Páginas editables y modos del libro (nueva entrada y edición), lápices, animación y foco.
8. Integración: `JournalPage`, botón en la Colección, "Restaurar datos de ejemplo" en Perfil.
9. Verificación final y documentación.

La animación de ir a la página nueva **reutiliza** `PageTurnOverlay` y la apertura reutiliza `CoverOpenOverlay`: no se escribe ninguna animación nueva.

## 2. Cambios por área

### 2.1 Contratos (`packages/contracts`)

El modelo `JournalEntry` y `Game` **no cambian**. Se añade un tipo de entrada de datos, que será también el cuerpo de la petición en la fase 3:

```ts
/** Fields the player writes. The service adds id, userId, loggedAt and images. */
export interface JournalEntryInput {
  gameId: string;
  status: GameStatus;
  rating?: Rating;
  review?: string;
  likedText?: string;
  dislikedText?: string;
  categoryRatings?: CategoryRatings;
  startedAt?: string; // ISO date, midnight UTC
  completedAt?: string; // ISO date, midnight UTC
  playtimeMinutes?: number;
}
```

`updateEntry` usa `Omit<JournalEntryInput, 'gameId'>`.

### 2.2 Servicios (`apps/web/src/services/`)

`types.ts`:

| Servicio | Cambio |
|---|---|
| `JournalService` | `listEntries()` sin cambios (más reciente primero). Nuevos: `createEntry(input: JournalEntryInput): Promise<JournalEntry>` y `updateEntry(id: string, input: Omit<JournalEntryInput, 'gameId'>): Promise<JournalEntry>` |
| `GameService` | `listGames()` devuelve el catálogo **más** los juegos propios. Nuevo: `createGame(title: string): Promise<Game>`; si el título coincide (normalizado) con uno existente, **devuelve el existente** en vez de duplicarlo |
| `SandboxService` (nuevo, **solo mock**) | `getStatus(): Promise<{ persistent: boolean }>` y `resetSampleData(): Promise<void>`. Se elimina junto al botón "Restaurar datos de ejemplo" en la fase 3 |
| `Services` | Añade `sandbox: SandboxService` |

`services/errors.ts` (nuevo): `ServiceError` con `code: 'duplicate_entry' | 'not_found' | 'invalid'`. El servicio lanza `duplicate_entry` al crear una segunda entrada para el mismo (`userId`, `gameId`), `not_found` al actualizar un `id` inexistente e `invalid` si la entrada no cumple los invariantes del modelo (reutiliza el validador de `lib/`).

`services/mock/`:

- **`store.ts` (nuevo):** el estado de cada instancia de `createMockServices`. `createMockServices({ delayMs, storage })` recibe un `storage` opcional con la forma mínima de `Storage` (`getItem`, `setItem`, `removeItem`); sin él, usa `window.localStorage` si existe. Los tests pasan uno falso en memoria, y `services/index.ts` usa el real.
  - Estado = `entries` (ejemplo + usuario) y `customGames`. **Nunca se muta** `MOCK_ENTRIES` ni `MOCK_GAMES`: cada instancia parte de una copia.
  - Se guarda una **instantánea** bajo la clave `game-journal:v1` con `{ version: 1, entries, customGames }`. Al cargar, si falta, está corrupta, no tiene la forma esperada o la versión no coincide, se ignora y se parte de los datos de ejemplo.
  - Toda lectura/escritura del almacenamiento va dentro de `try/catch`. Si falla, el estado sigue en memoria y `persistent` pasa a `false`.
  - `createEntry` asigna `id` (`entry-` + `crypto.randomUUID()`), `userId` (`MOCK_USER.id`), `loggedAt` (`new Date().toISOString()`) e `images: []`; omite los campos opcionales vacíos.
  - `createGame` genera `id` (`game-custom-` + uuid), `platforms: []`, `genres: []`, sin `coverUrl`.
  - `resetSampleData` vuelve a las copias de los datos de ejemplo y borra la clave.
- **`data/games.ts`:** 12 juegos nuevos (ver 2.6).
- Todas las respuestas siguen pasando por `respond(...)` (copias con `structuredClone`).

### 2.3 Lógica pura (`apps/web/src/lib/`)

| Archivo | Contenido |
|---|---|
| `text.ts` (nuevo) | `normalizeTitle(s)`: minúsculas, sin acentos (`normalize('NFD')`), espacios recortados y colapsados. Lo usan el buscador y el servicio |
| `entryDraft.ts` (nuevo) | Ver abajo |
| `gameSearch.ts` (nuevo) | `searchGames(collection, query, limit = 8)`: devuelve `{ results: { game, entry? }[]; canCreate: boolean; createTitle: string }`. Orden: coincidencia por prefijo, luego por contenido, luego alfabético. `canCreate` es falso con texto vacío o con coincidencia exacta normalizada |
| `library.ts` (cambio) | `chronological(journal)`: copia ordenada de **más antigua a más reciente** (desempate por `id`). `buildLibrary` sigue devolviendo `journal` más reciente primero (Inicio y Perfil) |
| `book.ts` (cambio) | `lastPosition(total)` (para volver a la última entrada al descartar la página nueva; el libro se abre en `START_POSITION`, la primera); `positionLabel`/`announcementLabel` aceptan un indicador `isNew` y usan "Nueva entrada"; el resto de la navegación se reutiliza tal cual (ver 3, "Página nueva como entrada virtual") |

`entryDraft.ts`:

- `EntryDraft`: `{ game?: { kind: 'existing'; gameId: string } | { kind: 'new'; title: string }; status?: GameStatus; rating?: Rating; review: string; likedText: string; dislikedText: string; categoryRatings: CategoryRatings; startedAt: string; completedAt: string; hours: string; minutes: string }` (fechas como `YYYY-MM-DD`, números como texto, tal como los entregan los campos).
- `emptyDraft(gameId?)`, `draftFromEntry(entry)` (fechas con `slice(0, 10)`, minutos totales → horas y minutos).
- `isDirty(initial, draft)`: compara por valor.
- `validateDraft(draft, today): DraftErrors`: juego obligatorio, título propio no vacío y ≤ 120, estado obligatorio, textos ≤ 2000, fecha de fin no anterior a la de inicio, fechas no futuras (`today` = día local `YYYY-MM-DD`), horas entero ≥ 0, minutos entero 0–59. Devuelve claves de i18n por campo.
- `draftToInput(draft, gameId): JournalEntryInput`: fechas a `YYYY-MM-DDT00:00:00.000Z`, `playtimeMinutes = horas × 60 + minutos` solo si hay algún valor, textos recortados y omitidos si quedan vacíos.
- Constantes: `TITLE_MAX = 120`, `TEXT_MAX = 2000`, `MINUTES_MAX = 59`.

### 2.4 Hooks (`apps/web/src/hooks/`)

| Hook | Responsabilidad |
|---|---|
| `useAsync` (cambio) | Pasa a devolver también `reload(): Promise<void>`, que **vuelve a cargar sin pasar por `loading`** (se conservan los datos mostrados hasta que llegan los nuevos). Un cambio de `load` sigue mostrando `loading`, como hoy |
| `useLibrary` (cambio) | Expone `reload` |
| `useJournalActions` (nuevo) | `createEntry`, `updateEntry` y `createGame` que llaman a `services`; los componentes no importan `services` |
| `useBookEditing` (nuevo) | La lógica del modo de escritura: `mode` (`reading` \| `new` \| `editing`), `draft`, `errors`, `dirty`, `startNew(gameId?)`, `startEdit(item)`, `setField`, `save()`, `discard()`, y `guard(action)`: ejecuta la acción si no hay cambios y, si los hay, la deja pendiente para el diálogo de confirmación (`pending`, `confirmLeave()`, `stay()`). Gestiona `saving` (impide el doble guardado con un `ref`) y `saveError` |
| `useUnsavedChangesGuard` (nuevo) | Envuelve `useBlocker` de React Router: con `dirty` bloquea la navegación entre vistas y expone el estado para mostrar el diálogo |
| `useSampleData` (nuevo) | `reset()` sobre `services.sandbox`, y `status` (`persistent`) para el aviso de almacenamiento |

### 2.5 Componentes (`apps/web/src/features/journal/` y compartidos)

**Cambios en lo existente**

| Pieza | Cambio |
|---|---|
| `JournalPage.tsx` | Pasa al libro los elementos en orden cronológico (`chronological`) y la colección completa (para el buscador); conecta `useJournalActions`, recarga tras guardar, el aviso de almacenamiento y `useUnsavedChangesGuard`; lee el estado de navegación `{ newEntryGameId }` que llega de la Colección |
| `JournalBook.tsx` | Usa `useBookEditing`; abre en la **primera** entrada; añade el modo `new` y el modo `editing`; muestra el lápiz flotante (portada cerrada y libro abierto), el lápiz de edición y la fila de Guardar/Descartar; coordina animación y foco |
| `BookControls.tsx` | Recibe `isNew`; etiqueta "Nueva entrada" |
| `EntryFirstPage.tsx` | Extrae la carátula a `GameCover`; el título deja más margen derecho para el lápiz de edición |
| `EntrySecondPage.tsx` | Añade el bloque `PlayRecord` (RF-16) junto al estado |
| `BlankSpread.tsx` | Sin cambios de comportamiento; el lápiz sigue disponible en el libro vacío |
| `components/ui/PolaroidCard.tsx` | Nueva prop opcional `action` (botón bajo la tarjeta) |
| `features/collection/CollectionPage.tsx` | Botón "Escribir entrada" en los juegos sin entrada (`Link` a `/journal` con `state`) |
| `features/profile/ProfilePage.tsx` | Sección "Datos de ejemplo" con "Restaurar datos de ejemplo" y su confirmación |

**Piezas nuevas**

| Pieza | Responsabilidad |
|---|---|
| `GameCover.tsx` | Carátula (imagen o `CoverPlaceholder`), extraída de `EntryFirstPage` para usarla también en el editor |
| `PlayRecord.tsx` | Lectura: "Empecé el …", "Terminé el …", "Tiempo jugado …"; omite lo que falta; nada si no hay ninguno. Usa `formatDate` (UTC) y `formatPlaytime`, que ya existen |
| `NewEntryPencil.tsx` | Botón flotante (`fixed`) con `Pencil` de lucide y nombre "Nueva entrada". Un único componente cubre la portada cerrada y el libro abierto (RF-2 y RF-3). Se coloca por encima de la barra inferior en móvil |
| `EditPencil.tsx` | Lápiz pequeño "Editar esta entrada" junto a la X de cerrar, en el contenedor del libro |
| `EditSpread.tsx` | Mismo `book-sheet` que `BookSpread` pero con las páginas editables, en doble página o de una en una según el `layout` |
| `EditFirstPage.tsx` | Encabezado (campo de juego o título), `GameCover`, `RatingInput` grande, marcos de captura vacíos y reseña |
| `EditSecondPage.tsx` | "¿Qué te gustó?", "¿Qué no te gustó?", cuatro `RatingInput` pequeños, selector de estado y `PlayedFields` |
| `GameSearchCombobox.tsx` | Combobox ARIA 1.2 sobre `searchGames`. Ver 3 |
| `RatingInput.tsx` | Grupo de opciones (radios nativos ocultos + estrellas SVG como etiquetas). Variante `sticker` (reutiliza la forma de `HandDrawnStars`) y variante `mini`. Botón "Quitar" cuando hay valor |
| `TextField.tsx` | `textarea` con aspecto de hoja pautada, etiqueta, contador al acercarse al límite y mensaje de error asociado (`aria-describedby`, `aria-invalid`) |
| `PlayedFields.tsx` | Dos `input type="date"` (con `max` = hoy) y dos `input type="number"` (horas, minutos) |
| `StatusSelect.tsx` | `select` nativo con opción inicial "Elige un estado" |
| `EditActions.tsx` | Fila "Guardar entrada" / "Descartar" bajo el libro, visible en todas las páginas; error de guardado con `role="alert"` |
| `components/ui/ConfirmDialog.tsx` | `<dialog>` nativo con `showModal()`: atrapa el foco, cierra con Esc, devuelve el foco. Lo usan el libro, el bloqueo de navegación y Perfil |

### 2.6 Datos mock

- 12 juegos nuevos en `MOCK_GAMES` (título, plataformas, géneros, año, desarrollador): Elden Ring, The Witcher 3, Portal 2, Animal Crossing: New Horizons, Super Mario Odyssey, Undertale, Cyberpunk 2077, God of War, Journey, Outer Wilds, Persona 5 Royal y Slay the Spire. Ninguno tiene entrada.
- 12 carátulas SVG en `apps/web/public/mock/covers/`, con el mismo estilo que las existentes (se generan con el script de la tarea del bloque B; no se añade el script al repositorio).
- Las entradas y capturas de ejemplo no cambian. Skyrim sigue sin carátula.

### 2.7 Rutas

Sin rutas nuevas. De la Colección a `/journal` se navega con **estado de navegación** (`<Link to="/journal" state={{ newEntryGameId }}>`); `JournalPage` lo consume y lo limpia con `navigate(..., { replace: true, state: null })` para que ni una recarga ni "atrás" lo repitan.

### 2.8 Textos (`lib/i18n/es.ts`)

Nuevos grupos (los nombres definitivos se fijan en las tareas):

- `book.new`: "Tu próxima aventura", "Nueva entrada" (nombre del lápiz, indicador y anuncio), "Elige un juego".
- `book.edit`: "Editar esta entrada", "Guardar entrada", "Descartar", "Entrada guardada: {title}", "No se pudo guardar. Inténtalo de nuevo.".
- `book.search`: etiqueta del buscador, "Ya está en tu diario", "Ir a su entrada", "Añadir «{title}» como juego nuevo", "Sin resultados", anuncio de resultados.
- `book.fields`: reseña, estado ("Elige un estado"), fechas ("Empecé el", "Terminé el"), tiempo ("Horas", "Minutos"), "Quitar valoración", contador de caracteres.
- `book.errors`: juego obligatorio, título vacío o demasiado largo, estado obligatorio, texto demasiado largo, fin anterior al inicio, fecha futura, horas y minutos no válidos.
- `book.playRecord`: "Empecé el {date}", "Terminé el {date}", "Tiempo jugado: {time}".
- `book.confirm`: título y descripción del diálogo, "Descartar los cambios", "Seguir escribiendo".
- `collection.writeEntry`: "Escribir entrada" (con el título del juego en el nombre accesible).
- `sampleData`: sección de Perfil, "Restaurar datos de ejemplo", confirmación, "Datos restaurados", y el aviso "No se pueden guardar los cambios en este navegador; se perderán al cerrar la página."

### 2.9 Tokens y estilos

- **Sin colores nuevos**: el texto de los campos usa `cocoa` sobre `page`; los errores usan `rose-deep` sobre `page` (≈ 6,9:1, se añade al test de contraste de `styles.test.ts`); los bordes de campos usan `cocoa-soft`.
- `book.css`: clases para la hoja pautada de los campos (gradiente repetido, sin imágenes), estado de foco de los campos y estrellas editables, y estilos del botón flotante.
- El foco visible global (`:focus-visible`, naranja oscuro) se mantiene; sobre el cuero se reutiliza el de `emboss` ya existente.

## 3. Decisiones técnicas

| Decisión | Justificación | Alternativa descartada |
|---|---|---|
| **La página nueva es una entrada virtual** en el índice `total` del libro; la navegación usa `total + 1` solo mientras el modo es `new` | Reutiliza `nextPosition`/`previousPosition`/`positionLabel` y sus tests, incluido el paso página a página en una sola página. No hay forma de entrar desde "siguiente" porque la entrada virtual solo existe en modo `new` | Una segunda máquina de posiciones para el borrador: duplica la lógica de `lib/book.ts` |
| **Modos del libro (`reading`/`new`/`editing`) en el hook `useBookEditing`**, no en `JournalBook` | `JournalBook` ya reúne apertura, animaciones, foco y teclado; la lógica de borrador, validación y confirmación es de negocio y se prueba mejor aislada (constitución §1.4) | Más `useState` dentro de `JournalBook` |
| **Todas las salidas pasan por `guard(action)`** (anterior/siguiente, X, lápices, "Ir a su entrada", Restaurar) | Un solo punto aplica RF-10; sin cambios la acción se ejecuta al instante | Comprobar `dirty` en cada manejador |
| **`useBlocker`** para el cambio de vista | Ya hay un router de datos (`createBrowserRouter`; los tests usan `createMemoryRouter`); sin dependencias. Se usa en `JournalPage` para que `JournalBook` siga sin depender del router | `beforeunload` (la spec dice que al recargar se pierde sin aviso); bloquear a mano los enlaces |
| **`dialog` nativo con `showModal()`** para las confirmaciones | La plataforma ya da trampa de foco, Esc e inercia del fondo; `happy-dom` 21 lo implementa (`showModal`, `close`) | Un modal propio con trampa de foco a mano; una librería |
| **Radios nativos para las estrellas editables** | Teclado (flechas), un solo tab-stop y anuncio del grupo y del valor sin código; las estrellas SVG son la etiqueta | `div` con `role="slider"` o botones sueltos: más código y peor soporte |
| **Combobox propio (patrón ARIA 1.2)** con la sugerencia "Ya está en tu diario" activable: al elegirla se va a esa entrada | Una sola interacción; el nombre accesible incluye "Ya está en tu diario. Ir a su entrada". Sin botones dentro de `option` (no es válido) | Sugerencia deshabilitada con un botón aparte dentro |
| **El juego propio se crea al guardar, no al elegir "Añadir como juego nuevo"** (`draft.game = { kind: 'new', title }`) | Descartar no deja juegos huérfanos en el catálogo. Si falla `createEntry` tras `createGame`, un reintento reutiliza el juego (el servicio devuelve el existente por título normalizado) | Crear el juego al elegirlo |
| **Instantánea completa** (`entries` + `customGames`) en `localStorage` con versión | Simple y fácil de validar; "restaurar" es borrar la clave | Guardar solo las diferencias con los datos de ejemplo: más complejo, y la ventaja (propagar cambios del ejemplo) no importa en un mock |
| **`SandboxService` separado**, solo mock | Mantiene `JournalService` y `GameService` idénticos a lo que tendrá la API real; el borrado de datos de ejemplo no existe en la fase 3 | Meter `reset` en `JournalService` |
| **`useAsync` con `reload` sin pasar por `loading`** | Tras guardar, el libro no se desmonta (conserva apertura y posición) | Cambiar `load` para recargar: `loading` desmonta el libro |
| **Recarga tras guardar y posición por id**: `JournalBook` guarda un `pendingEntryId` y un efecto sobre `items` mueve la posición a esa entrada cuando aparece | Evita un índice obsoleto entre guardar y recibir la lista nueva | Calcular el índice antes de la recarga |
| **Un solo lápiz flotante** (`fixed`) para portada cerrada y libro abierto | Cubre RF-2 y RF-3 sin anidar botones en la portada (que es un único `<button>`) | Un lápiz dentro de la portada: botón dentro de botón |
| **Un lápiz de edición junto a la X** para toda la doble página | Siempre visible mientras se lee una entrada, en doble y en una página; menos elementos que uno por página | Un lápiz por página |
| **Guardar/Descartar bajo el libro**, junto a los controles | Accesibles desde cualquier página, también en móvil con una sola página | Dentro de la segunda página: en móvil exigiría pasar a ella |
| **Orden cronológico en `chronological()`, no en el servicio** | `listEntries` mantiene su contrato para Inicio y Perfil; el orden de presentación es de la vista | Cambiar el orden del servicio |
| **Fechas como `YYYY-MM-DD` en el borrador y medianoche UTC al guardar**; "hoy" es el día local | Coincide con los datos de ejemplo y con `formatDate` (UTC): el día mostrado es el guardado | Guardar la hora local: el día cambiaría según el huso |
| **Estado de navegación** (no parámetro de URL) de la Colección al diario | No deja la URL "pegajosa": una recarga no vuelve a abrir la página nueva | `?new=<id>` en la URL |
| **Los tests inyectan un `storage` falso** y `test/setup.ts` limpia `localStorage` después de cada test | Los servicios son deterministas y los tests de vistas, que usan el `services` global, no se contaminan entre sí | Compartir el almacenamiento real entre tests |

## 4. Dependencias nuevas

**Ninguna.** Se usan `lucide-react` (`Pencil`), `react-router-dom` (`useBlocker`, `Link` con `state`) y APIs de la plataforma (`dialog`, `localStorage`, `crypto.randomUUID`, `Intl`). Node 22.14 y `happy-dom` 21.0.4 (comprobado: `HTMLDialogElement` con `showModal` y `close`).

## 5. Impacto en documentos base

- **`data-model.md`:** ya anotadas las reglas de la 003. Al cerrar el bloque de contratos se añade `JournalEntryInput`.
- **ADR-002:** ya creado (persistencia local en el servicio mock).
- **`architecture.md`:** sin cambios (la interfaz de servicios sigue siendo la frontera). Se añade a la lista de servicios el `SandboxService` solo mock.
- **Spec 002:** ya anotado el "Cambio posterior (003)". Al implementar, se actualizan los textos de sus RF-8, RF-9 y RF-5 para que describan el comportamiento nuevo, y su `plan.md`/`tasks.md` no se tocan.
- **`CLAUDE.md`:** al cerrar la feature, actualizar la arquitectura (servicios de escritura, `localStorage` en `services/mock`, modos del libro, `useBookEditing`) y el listado de features implementadas. Se propone al usuario, no se cambia en silencio.

## 6. Estrategia de verificación

### Automática

| Criterio de la spec | Cómo se verifica |
|---|---|
| 1 Orden cronológico y apertura en la primera | Test de `chronological` y de `lastPosition`; test de `JournalBook`: abre en la primera, "siguiente" avanza hacia lo más reciente; test de vista de que Inicio mantiene lo más reciente primero |
| 2 "Siguiente" no llega a la página nueva | Test de `JournalBook`: en la última entrada "siguiente" tiene `aria-disabled` |
| 3 Lápiz visible | Test: existe el botón "Nueva entrada" con el libro abierto, cerrado y vacío. A 360 px sin tapar nada: **manual** |
| 4 Una animación hasta la página nueva | Test con `allowMotion()`: aparece una sola capa de `PageTurnOverlay` con varias entradas; con movimiento reducido, ninguna |
| 5 Lápiz en la portada | Test: pulsar abre el libro y muestra "Tu próxima aventura"; abrir con la portada sigue funcionando |
| 6 Diario vacío | Test con servicio vacío: se puede crear la primera entrada |
| 7 Buscador, entradas existentes e "Ir a su entrada" | Tests de `searchGames` (acentos, mayúsculas, orden, `canCreate`); test del combobox (teclado, `aria-activedescendant`, Esc); test de `JournalBook`: la sugerencia navega a la entrada y pide confirmación si hay cambios |
| 8 Juego propio | Test de servicio (`createGame` idempotente por título normalizado); test de `JournalBook`: "Añadir «x»" y guardar crea juego y entrada |
| 9 Título y carátula al elegir | Test de `EditFirstPage` |
| 10 Campos y quitar valores | Tests de `RatingInput` (flechas, "Quitar"), `TextField`, `PlayedFields` y de `entryDraft` (conversión horas/minutos) |
| 11 Validación | Tests de `validateDraft` (cada regla) y de la vista: error junto al campo, `aria-invalid`, foco en el primero |
| 12 Guardar | Test de `useBookEditing` y de `JournalBook`: crea, muestra la entrada en lectura como última, anuncia, y un doble clic crea una sola |
| 13 Descartar | Tests con y sin cambios |
| 14 Confirmación al salir | Tests de `guard` en cada salida (anterior/siguiente, X, lápices, "Ir a su entrada"); test de `JournalPage` con `createMemoryRouter` para el bloqueo de navegación |
| 15 Edición | Tests: el lápiz abre el modo edición, el juego no se cambia, se pueden modificar todos los campos |
| 16 Conservación de `id`, `gameId`, `loggedAt` y orden; reflejo en otras vistas | Test de servicio (`updateEntry`) y de vistas Inicio/Colección/Perfil tras guardar |
| 17 Fechas y tiempo en lectura | Tests de `PlayRecord` (todos, solo algunos, ninguno) y del día mostrado con fecha en UTC |
| 18 Recarga conserva datos | Test de servicio: una segunda instancia sobre el mismo `storage` falso ve lo creado |
| 19 Duplicado rechazado | Test de servicio: `ServiceError` con `duplicate_entry` |
| 20 `localStorage` roto o ausente | Tests con `storage` que lanza al escribir/leer y con JSON corrupto o versión distinta: la app sigue con los datos de ejemplo y `persistent` es `false`; test de que `JournalPage` muestra el aviso |
| 21 Restaurar | Test de servicio y de `ProfilePage`: tras confirmar vuelve a los datos de ejemplo |
| 22 Botón en la Colección | Test: solo los juegos sin entrada lo muestran; navega con `state`; `JournalPage` abre en la página nueva con el juego elegido y limpia el estado |
| 23 Catálogo ampliado | Test de `services`: más juegos, todos con carátula salvo uno |
| 24 Solo teclado y anuncios | Tests de teclado de cada pieza y de la región `aria-live`; **manual** con lector de pantalla si es posible |
| 25 Móvil | Tests con `layout` forzado a `single`: se escribe página a página y se conserva el borrador al cambiar de página o de `layout` |
| 26 Sin mocks ni `localStorage` en componentes; textos i18n | Búsquedas (`grep`) en la verificación final: `localStorage` solo en `services/mock`, sin `services/mock` fuera de `services/` |
| 27 `typecheck`, `lint`, `test`, `build`, `prettier` | Comandos |
| Contraste de los nuevos pares de color | Ampliar `styles.test.ts` (`rose-deep` sobre `page`) |

Tests existentes que hay que ajustar: `useAsync.test.tsx` (la forma del resultado), `services.test.ts` (número de juegos, capturas, nuevos servicios), `views.test.tsx` y las pruebas de `JournalBook` que dan por hecho el orden (más reciente primero) y la apertura en la primera entrada (que vuelve a ser la de la 002).

### Manual (la hace el usuario)

- Aspecto de los lápices (flotante y de edición), de los campos sobre papel y de la página "Tu próxima aventura".
- La animación al ir a la página nueva y la apertura desde la portada; movimiento reducido activado.
- Responsive a 360 / 768 / 1280 px: el lápiz flotante no tapa la barra inferior, la X ni los controles; se escribe cómodamente con el teclado del móvil; los selectores de fecha del móvil.
- Teclado completo y, si es posible, lector de pantalla (combobox, estrellas, diálogos).
- Zoom de texto al 200 %.
- Recargar y comprobar que lo escrito sigue ahí; "Restaurar datos de ejemplo".

## 7. Riesgos

| Riesgo | Mitigación |
|---|---|
| `JournalBook` crece demasiado y se vuelve difícil de seguir | La lógica de modos y borrador va a `useBookEditing`; las páginas editables son componentes aparte; revisar tamaño tras el bloque G |
| Posición obsoleta entre guardar y recibir la lista recargada | `pendingEntryId` + efecto sobre `items`; test del recorrido completo con servicios falsos |
| Combobox y estrellas editables son lo más delicado de accesibilidad | Radios nativos y patrón ARIA 1.2 documentado; tests de teclado; verificación manual con lector de pantalla |
| `dialog` o `useBlocker` se comportan distinto en `happy-dom` | Probar ambos en la primera tarea que los use; si `dialog` falla, `div role="dialog" aria-modal` con trampa de foco propia detrás de la misma interfaz de `ConfirmDialog` |
| El lápiz flotante tapa contenido o la barra inferior en móvil | Margen inferior mayor que la barra, revisión manual a 360 px; ajustar posición tras la revisión |
| `localStorage` lleno, bloqueado o con datos viejos | Todo dentro de `try/catch`, versión de formato, aviso no bloqueante, `persistent = false`; tests de cada fallo |
| Tests que comparten `localStorage` se contaminan | Limpieza en `test/setup.ts` e inyección de `storage` falso en los servicios |
| Fechas que cambian de día según el huso horario | Guardar medianoche UTC, mostrar con `formatDate` (UTC), "hoy" como día local; tests con fechas en el borde |
| Teclado virtual del móvil tapa los campos | Campos en páginas con scroll propio; comprobar manualmente; no se fija la altura del libro por encima de la pantalla |
| Cambiar el orden del libro rompe tests y expectativas de la 002 | Hacerlo en el bloque E con `typecheck` y tests en verde antes de seguir |
| Cuota de `localStorage` por las carátulas | No se guardan imágenes: solo texto de entradas y juegos propios |
