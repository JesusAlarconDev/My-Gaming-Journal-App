# 004 — Navegar y encontrar en la Colección · Plan

- **Estado:** Implementado

## 1. Enfoque

Construir de lo puro a lo visual y entregar primero lo que el usuario quiere ver funcionando: **el circuito Colección → Diario** (RF-1 y RF-2), que es pequeño y casi está hecho. Después, la parte de buscar y filtrar.

1. **Destino del diario** (`lib/journalTarget.ts`): leer el estado de navegación (abrir una entrada o escribir una nueva) en una función pura y testeada.
2. **Circuito Colección → Diario:** `JournalBook` aprende a abrirse en una entrada; `JournalPage` usa el destino; la Colección muestra "Ver en el diario". Se puede probar a mano antes de seguir.
3. **Lógica de la vista de Colección** (`lib/collectionView.ts`): consulta, lectura/escritura de la URL, filtrado, orden y géneros. Todo puro.
4. **Piezas de interfaz:** `ChipGroup` (genérico) y `CollectionFilters`.
5. **Hook** `useCollectionView` y **integración** en `CollectionPage`.
6. Verificación final y documentación.

Sin cambios en `services/`, `packages/contracts`, datos mock, rutas ni dependencias.

## 2. Cambios por área

### 2.1 Contratos y servicios

**Ninguno.** `Game.genres`, `JournalEntry.rating`/`status`/`loggedAt` ya existen. La Colección sigue siendo `Library.collection` (`CollectionItem[]`) que entrega `useLibrary`; el filtrado ocurre en el cliente sobre esa lista, tras la interfaz de servicios (cuando haya backend, esa función se sustituye por una consulta al servidor).

### 2.2 Lógica pura (`apps/web/src/lib/`)

**`journalTarget.ts` (nuevo)** — lo que la Colección le pide a `/journal` por estado de navegación.

```ts
export type JournalTarget =
  | { kind: 'new'; gameId: string } // write the entry of this game (existing: newEntryGameId)
  | { kind: 'open'; gameId: string }; // open the book on the entry of this game

export function journalTargetState(target: JournalTarget): Record<string, string>;
export function readJournalTarget(state: unknown): JournalTarget | undefined;
```

- `journalTargetState` produce `{ newEntryGameId }` o `{ openEntryGameId }`. La clave `newEntryGameId` **no cambia** (los tests de la 003 la siguen viendo).
- `readJournalTarget` sustituye a `newEntryGameIdFrom` de `JournalPage`; tolera `null`, otros tipos y valores que no sean texto, y devuelve `undefined`.

**`collectionView.ts` (nuevo)** — todo lo de buscar, filtrar y ordenar. Reutiliza `normalizeTitle` de `lib/text.ts` y `CollectionItem` de `lib/library.ts`.

| Elemento | Contenido |
|---|---|
| Tipos | `StatusFilter = 'all' \| 'none' \| GameStatus`; `CollectionSort = 'default' \| 'title-asc' \| 'title-desc' \| 'rating' \| 'recent'`; `CollectionQuery = { q: string; status: StatusFilter; genre: string; sort: CollectionSort }` (`genre: ''` = todos) |
| `DEFAULT_QUERY` | `{ q: '', status: 'all', genre: '', sort: 'default' }` |
| `availableGenres(collection)` | Géneros únicos (agrupados por `normalizeTitle`, se conserva la primera escritura) ordenados con `Intl.Collator('es')`; vacío si ningún juego tiene géneros |
| `parseCollectionQuery(params, genres)` | `URLSearchParams` → `CollectionQuery`. Valor desconocido, vacío o repetido (se toma el primero) → valor por defecto. `genre` se acepta solo si coincide (normalizado) con uno de `genres` y se devuelve con **la escritura del dato** |
| `collectionQueryToParams(query)` | `CollectionQuery` → `URLSearchParams` **sin** los valores por defecto (`q` se escribe tal cual, sin recortar, para no pelear con quien teclea) |
| `isDefaultQuery(query)` | `q` recortado vacío y el resto por defecto |
| `activeFilterCount(query)` | Cuenta `status`, `genre` y `sort` distintos del valor por defecto (la búsqueda no cuenta) |
| `applyCollectionQuery(collection, query)` | Filtra (búsqueda por `normalizeTitle(title).includes(normalizeTitle(q))`, estado, género) y ordena. **Copia**; no muta la entrada |

Reglas de orden en `applyCollectionQuery` (todas estables, desempate final por `game.id`):

- `default`: orden de entrada.
- `title-asc` / `title-desc`: `Intl.Collator('es', { sensitivity: 'base', numeric: true })` sobre el título.
- `rating`: valoración descendente; sin valoración (con o sin entrada) al final; empate por título A–Z.
- `recent`: `entry.loggedAt` descendente; sin entrada al final por título A–Z.

La búsqueda es **subcadena literal** (no se construye ninguna expresión regular), así que `(`, `*` o `[` no dan problemas (caso límite de la spec).

### 2.3 Hooks (`apps/web/src/hooks/`)

**`useCollectionView(collection)` (nuevo)** — une la URL con la lógica pura.

- Lee `useSearchParams()` y calcula `genres = availableGenres(collection)` y `urlQuery = parseCollectionQuery(params, genres)`.
- **El texto de la búsqueda se guarda en un estado local** (`text`), con la URL como espejo: el campo no depende de que el router termine su transición para mostrar lo que se teclea. Al teclear se actualiza `text` y la URL (`replace`); si la URL cambia desde fuera (botón "Atrás", "Limpiar filtros") se sincroniza el texto *ajustando el estado durante el render*, el mismo patrón que `JournalBook` ya usa para `pendingEntryId`.
- Devuelve `{ query, setStatus, setGenre, setSort, setSearch, clear, results, genres, total, filtersActive, isDefault }`.
- Todo cambio usa `setSearchParams(next, { replace: true })`, para que "Atrás" salga de la Colección y no recorra cada tecla (Suposición 1). Conserva los parámetros ajenos a esta vista.
- `results` se calcula con `useMemo` sobre `collection` y la consulta efectiva.

### 2.4 Componentes

**Cambios en lo existente**

| Pieza | Cambio |
|---|---|
| `features/collection/CollectionPage.tsx` | Cuando hay datos, delega en una pieza interna `CollectionView` (necesita la lista cargada para el hook). Cada tarjeta lleva **un** `Link` a `/journal`: "Escribir entrada" (`kind: 'new'`) o "Ver en el diario" (`kind: 'open'`), ambos con `buttonStyles('secondary', 'w-full')` y el estado de `journalTargetState`. Muestra `CollectionFilters`, el contador, la cuadrícula y el vacío "Ningún juego coincide" |
| `features/journal/JournalPage.tsx` | Usa `readJournalTarget` en lugar de `newEntryGameIdFrom`; pasa `startNewEntryFor` o `openEntryFor` según el tipo; el estado se sigue leyendo en el primer render y limpiando con `navigate(path, { replace: true, state: null })` |
| `features/journal/JournalBook.tsx` | Nueva prop `openEntryFor?: string` (ver abajo) |
| `lib/i18n/es.ts` | Textos nuevos (2.6) |

**`JournalBook` — abrir en una entrada.** Igual que `startNewEntryFor`, se lee **solo al dibujarse por primera vez**:

- `const [startIndex] = useState(() => items.findIndex((i) => i.game.id === openEntryFor))`; si es `-1` (juego sin entrada o desconocido, o la prop no viene) el libro se comporta como siempre.
- Con un índice válido: `open` empieza en `true` y `position` en `{ entryIndex: startIndex, side: 'first' }`. **No** se activa `opening`, así que no hay animación de portada con ni sin movimiento reducido (criterio 3).
- El foco: `headingFocus` empieza en `1` en ese caso, y el efecto que ya existe lleva el foco al `h2` de la entrada. El texto de `announcement` empieza con `announcementLabel(...)` ("Entrada N de M: título"); además el grupo del libro ya tiene ese `aria-label`.
- `startNewEntryFor` tiene prioridad si llegaran las dos (no ocurre: `readJournalTarget` devuelve un solo destino).

**Piezas nuevas**

| Pieza | Responsabilidad |
|---|---|
| `components/ui/ChipGroup.tsx` | Grupo de opciones excluyentes con aspecto de chip. `fieldset` + `legend` (visible u oculta con `hideLegend`); cada opción es un `input type="radio"` con `sr-only` y una `label` con aspecto de chip. Props: `name`, `legend`, `options: { value: string; label: string }[]`, `value`, `onChange(value)`. Mismo patrón que `RatingInput` de la 003 (un solo Tab, flechas del navegador). La opción elegida se marca con **borde, fondo `cocoa` y un icono `Check`** (el color no es el único indicador); el foco usa `has-[:focus-visible]:` con el contorno global. Los chips se pliegan con `flex-wrap`. Es del Design System porque lo usan dos grupos (estado y orden) |
| `features/collection/CollectionFilters.tsx` | Búsqueda (`type="search"` dentro de un `div role="search"`, con `label`), botón del panel (`aria-expanded`, `aria-controls`, "Ver todos los filtros" / "Ocultar filtros" más el recuento entre paréntesis), el panel (`ChipGroup` de estado, `ChipGroup` de orden y el `select` de género), el contador `role="status"` y "Limpiar filtros". Recibe valores y manejadores del hook; no conoce `useSearchParams` |

Decisiones de la pieza:

- **El panel se oculta con el atributo `hidden`** en un contenedor propio (sin clases de `display` en ese mismo elemento): así los controles no reciben Tab ni los lee el lector de pantalla (criterio 11) y no hace falta código.
- El panel arranca **abierto** si, al montar, `activeFilterCount(query) > 0` (criterio 13); no se guarda en la URL.
- El `select` de género muestra "Todos los géneros" + `genres`; si `genres` está vacío se renderiza `disabled`.
- "Limpiar filtros" llama a `clear()` y enfoca el campo de búsqueda con un `ref`.
- Los controles del panel usan los mismos bordes y fondos que los botones secundarios (`border-cocoa`, `bg-paper`).

### 2.5 Rutas y URL

Sin rutas nuevas. Parámetros de `/collection`: `q`, `status` (`playing`…`on_hold`, `none`), `genre`, `sort` (`title-asc`, `title-desc`, `rating`, `recent`). Los valores por defecto no aparecen.

### 2.6 Textos (`lib/i18n/es.ts`, grupo `collection`)

Los nombres definitivos se fijan en las tareas:

- Botón de entrada existente: "Ver en el diario" y su nombre accesible "Ver en el diario la entrada de {title}".
- Búsqueda: etiqueta "Buscar por título" y marcador.
- Panel: "Ver todos los filtros", "Ver todos los filtros ({count})", "Ocultar filtros".
- Estado: leyenda "Estado", "Todos", "Sin entrada" (los cinco estados reutilizan `status.*`).
- Orden: leyenda "Ordenar por", "Predeterminado", "Título (A–Z)", "Título (Z–A)", "Mejor valorados", "Más recientes".
- Género: etiqueta "Género", "Todos los géneros".
- Contador: "{shown} de {total} juegos" y la variante "{shown} de {total} juego" (cuando `total` es 1).
- Vacío: "Ningún juego coincide", "Prueba con otra búsqueda o quita algún filtro.", "Limpiar filtros".

### 2.7 Tokens y estilos

**Sin colores nuevos.** Chip sin elegir: `text-cocoa` sobre `bg-paper` con borde `cocoa` (el par del botón secundario); chip elegido: `text-paper` sobre `bg-cocoa` (el par del botón primario). Se añaden los pares `cocoa`/`paper` a `styles.test.ts` si todavía no están, para dejar el contraste comprobado. Sin animaciones nuevas; si hay una transición de color, va con `motion-safe:`.

## 3. Decisiones técnicas

| Decisión | Justificación | Alternativa descartada |
|---|---|---|
| **Destino del diario como tipo `JournalTarget`** en `lib/journalTarget.ts`, con dos claves de estado (`newEntryGameId`, `openEntryGameId`) | Una sola función lee y valida el estado; la clave existente no cambia, así que los tests y el código de la 003 siguen valiendo | Duplicar `newEntryGameIdFrom` para la clave nueva; un solo `kind` genérico que obliga a migrar la 003 |
| **`JournalBook` recibe `openEntryFor` y lo lee una vez** | Es el patrón de `startNewEntryFor`; el libro ya sabe abrirse sin animación y llevar el foco al `h2` (`headingFocus`) | Un efecto que mueva la posición tras montar: un primer render con la portada cerrada |
| **Texto de búsqueda en estado local con la URL de espejo** | Con React Router 7 los cambios de URL pueden demorarse (transiciones); un campo controlado por la URL puede saltar o perder letras | Que el campo dependa solo de `useSearchParams` |
| **`replace` al cambiar filtros** | "Atrás" sale de la Colección en vez de recorrer cada letra (Suposición 1) | `push`: el historial se llena de estados intermedios |
| **Panel con atributo `hidden`** | La plataforma excluye del Tab y del árbol de accesibilidad; menos código que gestionar `inert` o `tabIndex` | Ocultar con `max-height`/`opacity` (los controles seguirían enfocables) |
| **`ChipGroup` con radios nativos**, como `RatingInput` | Teclado (un Tab y flechas) y anuncio de grupo/valor sin código; patrón ya aceptado en la 003 | Botones con `aria-pressed`: 7 paradas de Tab; `role="radiogroup"` con `div`s: más código y peor soporte |
| **`select` nativo para el género** | La lista de géneros crece con los juegos propios y el proveedor externo; una fila de chips no escalaría | Chips o combobox propio |
| **Filtrado en `lib/` sobre `Library.collection`**, sin tocar servicios | La paginación y los filtros del servidor llegan con el backend; esta función se sustituye entonces por una consulta | Añadir `listGames(query)` a `GameService` ahora: diseñar la API sin necesidad |
| **Búsqueda por subcadena literal con `normalizeTitle`** | Reutiliza la normalización del buscador de la 003 (acentos, mayúsculas, espacios); sin expresiones regulares no hay caracteres especiales que escapar | `RegExp` con escape |
| **Orden alfabético con `Intl.Collator('es', { sensitivity: 'base', numeric: true })`** | Ignora acentos y mayúsculas y ordena "2" antes que "10"; Node 22 y los navegadores traen los datos de `es` | `localeCompare` sin opciones |
| **El filtro por género se valida contra los géneros de la Colección** | Un `?genre=` que ya no existe vuelve al valor por defecto, como pide la spec | Aceptar cualquier texto: lista vacía "sin resultados" por un enlace viejo |
| **`CollectionView` interno a la página** que monta el hook solo con datos | El hook necesita la colección cargada para validar el género y decidir si el panel arranca abierto | Un hook que acepte `collection` indefinida y recalcule al llegar |

## 4. Dependencias nuevas

**Ninguna.** `useSearchParams` (`react-router-dom` 7.18), `lucide-react` (`Check`, `Search` o `SlidersHorizontal`, ChevronDown), `Intl.Collator` y el atributo `hidden` de la plataforma. Node 22.14 y `happy-dom` 21 (el `fieldset`, los radios y `hidden` son estándar).

## 5. Impacto en documentos base

- **`prd.md`:** actualizar la fila "Relación Collection ↔ Journal": el circuito de navegación queda cerrado; el contenido de la Colección sigue siendo provisional hasta el proveedor externo.
- **`data-model.md`:** actualizar "Pendiente de confirmar" con lo mismo. Sin cambios de modelo.
- **`architecture.md`:** sin cambios.
- **Spec 003:** anotar en su sección 9 que búsqueda, filtros y orden de la Colección pasan a la 004. No se tocan su `plan.md` ni su `tasks.md`.
- **`CLAUDE.md`:** al cerrar la feature, añadir la 004 a la lista de implementadas y describir `lib/collectionView.ts`, `lib/journalTarget.ts`, `useCollectionView`, `ChipGroup` y la URL de la Colección. Se propone al usuario, no se cambia en silencio.
- **Sin ADR:** no cambia ninguna decisión arquitectónica.

## 6. Estrategia de verificación

### Automática

| Criterio de la spec | Cómo se verifica |
|---|---|
| 1 Un botón por tarjeta, ni imagen ni tarjeta clicables | Test de `CollectionPage`: cada una de las 19 tarjetas tiene un único enlace; con entrada "Ver en el diario", sin entrada "Escribir entrada"; `img` y `article` no son enlaces |
| 2 Abre en la entrada, foco y anuncio | Test con `renderApp`: pulsar "Ver en el diario" de Hades lleva a `/journal`, el libro está abierto, el `h2` "Hades" tiene el foco y el grupo se llama "Entrada N de M: Hades" |
| 3 Sin animación de portada | Test de `JournalBook` con `allowMotion()`: con `openEntryFor` no aparece `CoverOpenOverlay` y con movimiento reducido tampoco |
| 4 No se reabre | Test de `JournalPage`: tras abrir, `location.state` es `null`; un `router.navigate('/journal')` posterior muestra la portada cerrada |
| 5 Destino sin entrada o desconocido | Test de `JournalBook` y de `readJournalTarget` (valores raros → `undefined`); el libro queda con la portada cerrada |
| 6 Búsqueda | Tests de `applyCollectionQuery` (acentos, mayúsculas, espacios, caracteres de regex, vacío) y de la vista (teclear reduce la cuadrícula) |
| 7 Estado y "Sin entrada" | Tests de `applyCollectionQuery` para cada estado, `none` y `all` |
| 8 Género | Tests de `availableGenres` (únicos, orden, sin géneros) y de `applyCollectionQuery` (varios géneros por juego; sin géneros solo con "todos") |
| 9 Combinación | Test de `applyCollectionQuery` con búsqueda + estado + género |
| 10 Órdenes | Tests de cada orden: títulos con acentos y números, valoraciones iguales y ausentes, `recent` con y sin entrada y misma fecha |
| 11 Panel cerrado/abierto | Test de la vista: cerrado por defecto, los controles no son accesibles (`queryByRole` falla), `aria-expanded`, el texto del botón cambia |
| 12 Recuento en el botón | Test: con panel cerrado y 2 filtros, el botón dice "(2)"; la búsqueda no suma |
| 13 Panel abierto con filtros en la URL | Test con `renderApp` en `/collection?status=playing`: panel abierto y chip marcado |
| 14 Contador | Test: "N de M juegos" cambia al filtrar, está en un `role="status"`, con panel abierto y cerrado |
| 15 Sin resultados | Test: vacío "Ningún juego coincide" con "Limpiar filtros" |
| 16 Limpiar | Test: solo aparece con algo distinto del defecto, restablece todo y deja el foco en la búsqueda |
| 17 URL | Tests de `parseCollectionQuery` / `collectionQueryToParams` (sin defaults, ida y vuelta) y de la vista (`router.state.location.search`) |
| 18 "Atrás" conserva filtros | Test con `renderApp`: filtrar, "Ver en el diario", `router.navigate(-1)`, los filtros siguen |
| 19 Parámetros desconocidos | Tests de `parseCollectionQuery` (`status=foo`, `sort=bar`, `genre=inexistente`, `q` repetido) y de la vista sin error |
| 20 Reflejo tras escribir | Test con `useFastServices`: guardar una entrada en `/journal`, volver y comprobar tarjetas, contador y filtros |
| 21 Colección vacía | Test con servicio vacío: sin controles, `EmptyState` actual |
| 22 Teclado | Tests de `ChipGroup` (clic y cambio de valor, un solo Tab, `fieldset`/`legend`) con `userEvent`/`fireEvent`. **Las flechas entre radios las hace el navegador y `happy-dom` no las reproduce**: se comprueban a mano |
| 23 `typecheck`, `lint`, `test`, `build`, `prettier`, textos en i18n, sin cambios en `services/` ni `contracts` | Comandos y `git diff --stat` por rutas |
| Contraste de los pares nuevos | Ampliar `styles.test.ts` con `cocoa`/`paper` si falta |

Tests existentes a ajustar: `CollectionPage.test.tsx` (hoy supone que los juegos con entrada **no** tienen enlace y que solo 13 lo tienen: ahora las 19 tarjetas tienen uno), y las pruebas de `views` / `JournalPage` que leen el estado `newEntryGameId` si usan `newEntryGameIdFrom`.

### Manual (la hace el usuario)

- Aspecto de los chips (elegido / sin elegir), del panel plegable, del botón con recuento y de los controles a 360 / 768 / 1280 px, sin scroll horizontal.
- "Ver en el diario" desde varios juegos: el libro llega abierto en su entrada, en doble página y en una página.
- Flechas del teclado dentro de los grupos de chips; Tab no entra en el panel cerrado.
- Lector de pantalla, si es posible: el grupo del chip, el anuncio del contador y el cambio de entrada al llegar al diario.
- Filtrar, recargar, copiar la dirección en otra pestaña y volver con "Atrás" desde el diario.
- Zoom de texto al 200 %.

## 7. Riesgos

| Riesgo | Mitigación |
|---|---|
| El campo de búsqueda salta o pierde letras si lo gobierna la URL | Texto en estado local con la URL de espejo; test de teclear varias letras seguidas |
| Las flechas entre radios no se pueden probar en `happy-dom` | Probar el cambio por clic y el marcado; las flechas se anotan como comprobación manual en `tasks.md` |
| `Intl.Collator('es')` ordena distinto según el entorno | Los tests usan títulos con acentos y números y comparan con el orden esperado; Node 22 trae ICU completo |
| Un `?genre=` que ya no existe deja la Colección vacía por un enlace viejo | `parseCollectionQuery` lo valida contra los géneros disponibles |
| El panel `hidden` se rompe si se le añade una clase de `display` | Contenedor propio solo con `hidden`; test de que los controles no son accesibles cerrado |
| Tres botones iguales ("Escribir entrada" / "Ver en el diario") confunden a un lector de pantalla | El nombre accesible incluye el título del juego en ambos |
| Abrir el libro por estado no lleva el foco al `h2` por el orden de efectos | Test de foco; si falla, forzar el foco en el efecto de `headingFocus` |
| Filtros activos "perdidos" con el panel cerrado | El botón muestra el recuento, "Limpiar filtros" siempre visible y el panel arranca abierto cuando la URL trae filtros |
| `JournalBook` ya es grande | El cambio son pocas líneas (estado inicial); no se añade lógica nueva al componente |
| Tests de `CollectionPage` frágiles tras cambiar a "todas con enlace" | Ajustar los helpers (`cardOf`, `linkOf`) en el primer bloque, antes de seguir |
