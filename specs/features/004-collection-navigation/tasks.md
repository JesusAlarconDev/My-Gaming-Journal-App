# 004 — Navegar y encontrar en la Colección · Tasks

- **Estado:** Implementadas

Leyenda: `[ ]` pendiente · `[x]` completada **y verificada**. Las tareas con verificación _manual_ o _revisión visual_ las confirma el usuario. No empezar sin aprobación de spec, plan y tareas.

Los bloques siguen el orden del plan, pero empezando por lo que el usuario quiere ver funcionando: primero el **circuito Colección → Diario** (bloque B, con una revisión visual al final), después la lógica de buscar y filtrar, el hook, las piezas de interfaz y la integración. Cada bloque deja `typecheck`, `lint` y `test` en verde antes de pasar al siguiente.

Los textos (bloque A) se añaden por adelantado para que la lógica y los componentes puedan usar claves tipadas. Sus nombres definitivos se ajustan al implementar cada pieza, y en la verificación final se retiran las claves que no se usen.

## Bloque A — Textos y estilos

- [x] A1. En `lib/i18n/es.ts`, ampliar el grupo `collection` con los textos del plan 2.6: "Ver en el diario" y su nombre accesible ("Ver en el diario la entrada de {title}"); búsqueda (etiqueta y marcador); panel ("Ver todos los filtros", "Ver todos los filtros ({count})", "Ocultar filtros"); estado (leyenda "Estado", "Todos", "Sin entrada"); orden (leyenda "Ordenar por", "Predeterminado", "Título (A–Z)", "Título (Z–A)", "Mejor valorados", "Más recientes"); género (etiqueta y "Todos los géneros"); contador ("{shown} de {total} juegos" y la variante singular para `total` = 1); vacío ("Ningún juego coincide", descripción y "Limpiar filtros"). _Verif.: `typecheck` e `i18n.test.ts` en verde._
- [x] A2. Ampliar `styles.test.ts` con los pares de los chips y controles si todavía no están: `cocoa` sobre `paper` (chip sin elegir) y `paper` sobre `cocoa` (chip elegido), ≥ 4.5:1. Sin colores nuevos en `styles.css`. _Verif.: `npm test` (contraste)._

## Bloque B — Circuito Colección → Diario

- [x] B1. Crear `lib/journalTarget.ts` con el tipo `JournalTarget` (`{ kind: 'new' | 'open'; gameId }`), `journalTargetState(target)` (produce `{ newEntryGameId }` o `{ openEntryGameId }`; la clave existente no cambia) y `readJournalTarget(state)` (tolera `null`, otros tipos y valores que no son texto). _Verif.: `journalTarget.test.ts` (ida y vuelta de cada tipo; `null`, `undefined`, número, objeto vacío, clave con valor no textual y clave vacía → `undefined`)._
- [x] B2. En `JournalBook`, añadir la prop `openEntryFor?: string` y leerla solo al dibujarse por primera vez: con una entrada que coincida, el libro empieza abierto en su primera página, sin `CoverOpenOverlay` (con y sin movimiento reducido), con `headingFocus` inicial para llevar el foco al `h2` y con el anuncio "Entrada N de M: título"; con un juego sin entrada, desconocido o sin la prop, se comporta como siempre. _Verif.: tests de `JournalBook` (abre en la entrada pedida en el medio, la primera y la última; en `spread` y `single`; sin capa de apertura con `allowMotion()` y con movimiento reducido; foco en el `h2`; grupo con el `aria-label` esperado; juego sin entrada y juego desconocido → portada cerrada; los tests existentes siguen en verde)._
- [x] B3. En `JournalPage`, sustituir `newEntryGameIdFrom` por `readJournalTarget`: pasar `startNewEntryFor` o `openEntryFor` según el tipo, y limpiar el estado con `navigate(path, { replace: true, state: null })` como hoy. _Verif.: tests de `JournalPage` con `renderApp` (`{ openEntryGameId }` abre la entrada y se limpia el estado; `{ newEntryGameId }` sigue abriendo la página nueva; recargar o `router.navigate('/journal')` después deja la portada cerrada; estado desconocido sin efecto)._
- [x] B4. En `CollectionPage`, mostrar en cada tarjeta un único enlace a `/journal` con el estado de `journalTargetState`: "Escribir entrada" (`kind: 'new'`) si no hay entrada y "Ver en el diario" (`kind: 'open'`) si la hay, ambos con `buttonStyles('secondary', 'w-full')` y el título del juego en el nombre accesible. Ajustar `CollectionPage.test.tsx`, que hoy da por hecho que los juegos con entrada no tienen enlace. _Verif.: tests (las 19 tarjetas tienen exactamente un enlace; Hades, Celeste y Stardew Valley → "Ver en el diario"; Elden Ring → "Escribir entrada"; ni la imagen ni la tarjeta son enlaces; pulsar "Ver en el diario" de Hades lleva a `/journal` con `{ openEntryGameId: 'game-hades' }` y el libro se ve abierto en esa entrada con el foco en su `h2`; "Escribir entrada" sigue abriendo la página nueva con el juego elegido)._
- [x] B5. Revisión visual del circuito: desde la Colección, "Ver en el diario" en varios juegos con entrada (el libro llega abierto en su entrada, en escritorio y en móvil), "Escribir entrada" en uno sin entrada, y "Atrás" desde el diario. _Verif.: revisión visual (usuario)._

## Bloque C — Lógica de la vista de Colección (`lib/`)

- [x] C1. Crear `lib/collectionView.ts` con los tipos (`StatusFilter`, `CollectionSort`, `CollectionQuery`), `DEFAULT_QUERY`, `availableGenres(collection)` (únicos agrupados por `normalizeTitle`, se conserva la primera escritura, orden con `Intl.Collator('es')`), `isDefaultQuery(query)` (`q` recortado vacío) y `activeFilterCount(query)` (cuenta estado, género y orden distintos del defecto; la búsqueda no cuenta). _Verif.: `collectionView.test.ts` (géneros únicos y ordenados con acentos, "Plataformas" y "plataformas" como uno solo, juegos sin géneros, colección vacía; `isDefaultQuery` con `q` de solo espacios; recuento con 0, 1, 2 y 3 filtros y con solo búsqueda)._
- [x] C2. Añadir `parseCollectionQuery(params, genres)` y `collectionQueryToParams(query)`: valor desconocido, vacío o repetido (se toma el primero) → valor por defecto; `genre` se acepta solo si coincide (normalizado) con uno disponible y se devuelve con la escritura del dato; los valores por defecto no se escriben; `q` se escribe sin recortar. _Verif.: tests (ida y vuelta de cada parámetro; `?status=foo&sort=bar&genre=inexistente` → defectos; `?q=a&q=b` → `a`; `status` en mayúsculas desconocido; `none` y los cinco estados válidos; género con otra escritura de acentos; URL sin parámetros → `DEFAULT_QUERY`; la consulta por defecto produce parámetros vacíos)._
- [x] C3. Añadir `applyCollectionQuery` (parte de filtrado, orden `default`): búsqueda por subcadena de `normalizeTitle`, filtro por estado (`all`, `none` y los cinco estados) y por género (los juegos sin géneros solo con "todos"), combinados con "y", sin mutar la entrada. _Verif.: tests (acentos y mayúsculas: `zelda`, `ZELDA`, `Zélda`; espacios alrededor; texto vacío o solo espacios; `(`, `*` y `[` como texto literal; cada estado y `none`; un juego con varios géneros aparece en cada uno; juego propio sin géneros; combinación de búsqueda + estado + género; sin resultados; la entrada no se muta; el orden por defecto se conserva)._
- [x] C4. Añadir los órdenes a `applyCollectionQuery`: `title-asc` y `title-desc` (`Intl.Collator('es', { sensitivity: 'base', numeric: true })`), `rating` (descendente; sin valoración con o sin entrada al final; empate por título) y `recent` (`loggedAt` descendente; sin entrada al final por título), todos estables con desempate por `game.id`. _Verif.: tests de cada orden (títulos con acentos, números y símbolos; "2" antes que "10"; valoraciones iguales; todos sin valoración; `recent` con misma fecha y con ninguna entrada; la entrada no se muta; el orden se aplica sobre el resultado filtrado)._

## Bloque D — Hook

- [x] D1. Crear `hooks/useCollectionView(collection)`: lee `useSearchParams`, calcula `genres` y la consulta efectiva con `parseCollectionQuery`, guarda el texto de la búsqueda en estado local con la URL de espejo (se sincroniza al cambiar desde fuera ajustando el estado durante el render), cambia filtros con `setSearchParams(next, { replace: true })` conservando parámetros ajenos, y devuelve `{ query, text, setSearch, setStatus, setGenre, setSort, clear, results, genres, total, filtersActive, isDefault }`. _Verif.: `useCollectionView.test.tsx` con `createMemoryRouter` (la URL refleja cada cambio sin valores por defecto; teclear varias letras seguidas no pierde ninguna; un cambio de URL externo —`router.navigate`— actualiza el texto y los resultados; `clear` restablece todo; parámetros desconocidos se ignoran; `replace`: el historial no crece; otros parámetros se conservan)._

## Bloque E — Piezas de interfaz

- [x] E1. Crear `components/ui/ChipGroup.tsx`: `fieldset` con `legend` (opcionalmente oculta), una opción por `input type="radio"` con `sr-only` y una `label` con aspecto de chip; la opción elegida se distingue con borde, fondo `cocoa` e icono `Check`; foco con `has-[:focus-visible]:`; los chips se pliegan con `flex-wrap`. _Verif.: tests de `ChipGroup` (un grupo con nombre accesible; una opción marcada; pulsar otra llama a `onChange` con su valor; el icono solo en la elegida; sin icono ni color como único indicador; nombres únicos por `name`); las flechas del teclado quedan como comprobación manual en G4._
- [x] E2. Crear `features/collection/CollectionFilters.tsx`: búsqueda (`type="search"` en un `div role="search"` con `label`), botón del panel con `aria-expanded`/`aria-controls` y recuento, panel en un contenedor con el atributo `hidden` (cerrado por defecto y abierto si al montar hay filtros del panel activos) con `ChipGroup` de estado, `ChipGroup` de orden y `select` de género (deshabilitado si no hay géneros), contador `role="status"` siempre visible, y "Limpiar filtros" solo si no es el defecto, que enfoca la búsqueda. Recibe valores y manejadores; no conoce el router. _Verif.: tests (panel cerrado: los controles no son accesibles —`queryByRole` los ignora— y el botón dice "Ver todos los filtros" con `aria-expanded="false"`; abrirlo muestra los controles y el texto pasa a "Ocultar filtros"; recuento "(2)" con el panel cerrado y la búsqueda sin sumar; arranca abierto si hay filtros; el contador cambia con las props, singular con `total` = 1; "Limpiar filtros" solo con algo distinto del defecto, visible con el panel cerrado, y deja el foco en la búsqueda; el `select` lista "Todos los géneros" y los géneros, y está deshabilitado sin géneros; todos los controles tienen nombre accesible)._

## Bloque F — Integración

- [x] F1. En `CollectionPage`, cuando hay datos, montar una pieza interna `CollectionView` que use `useCollectionView(library.data.collection)`, muestre `CollectionFilters` y la cuadrícula de los `results` (manteniendo `PolaroidCard`, las inclinaciones y el botón de B4). Con la Colección vacía no aparecen controles y se mantiene el `EmptyState` actual. _Verif.: tests de la vista (teclear reduce la cuadrícula y el contador; los chips de estado y orden y el `select` de género filtran y ordenan; "Mejor valorados" y "Más recientes" cambian el orden de las tarjetas; con la Colección vacía no hay controles)._
- [x] F2. Añadir el vacío "Ningún juego coincide" con el botón "Limpiar filtros" cuando ningún juego cumple los filtros (distinto del vacío de la Colección sin juegos). _Verif.: tests (búsqueda sin coincidencias; estado sin juegos; combinación sin resultado; el botón restablece, enfoca la búsqueda y vuelve a mostrar todos)._
- [x] F3. Tests de integración con `renderApp` y `useFastServices`: la URL (`router.state.location.search`) refleja búsqueda, estado, género y orden sin los valores por defecto; abrir `/collection?status=playing&sort=rating` muestra los controles y el panel abiertos; parámetros desconocidos se ignoran sin error; filtrar → "Ver en el diario" → `router.navigate(-1)` conserva los filtros; tras guardar una entrada en `/journal` y volver, tarjetas, contador, filtros y lista de géneros reflejan el cambio. _Verif.: los tests citados._
- [x] F4. Revisión visual de la Colección: aspecto de los chips (elegido / sin elegir), del panel plegable y del botón con recuento; búsqueda, filtros y orden con varios juegos; recargar con filtros y volver con "Atrás" desde el diario. _Verif.: revisión visual (usuario)._

## Bloque G — Verificación final

- [x] G1. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y `npx prettier --check .` sin errores. _Verif.: comandos._
- [x] G2. Revisión de cobertura: cada criterio de aceptación 1–23 de la spec tiene un test o una comprobación manual (ver la tabla de cobertura al final). _Verif.: revisión de la tabla contra los tests existentes._
- [x] G3. Búsquedas de control: ningún componente importa `services/mock`; `localStorage` solo en `services/mock`; sin cambios en `services/`, `packages/contracts` ni datos mock (`git diff --stat` por rutas); no se tocaron `package.json` ni `package-lock.json`; sin textos de interfaz fuera de `lib/i18n/es.ts`; retirar las claves de i18n que no se usen. _Verif.: `grep` y revisión del diff._
- [x] G4. Checklist de accesibilidad: teclado completo (buscar, abrir y cerrar el panel, elegir chips con flechas, elegir género, limpiar, abrir "Ver en el diario"); un Tab entra en cada grupo de chips y las flechas cambian de opción; Tab no entra en el panel cerrado; foco visible; un único `h1`; contador anunciado; la opción elegida no depende solo del color; `prefers-reduced-motion`; zoom de texto al 200 %; y lector de pantalla si es posible. _Verif.: manual (usuario)._
- [x] G5. Revisión responsive a 360 / 768 / 1280 px: sin scroll horizontal, los chips se pliegan, la búsqueda, el botón del panel, el contador y "Limpiar filtros" caben. _Verif.: manual (usuario)._
- [x] G6. Documentación: actualizar la fila "Relación Collection ↔ Journal" del `prd.md` y la sección "Pendiente de confirmar" de `data-model.md` (circuito cerrado; contenido de la Colección aún provisional); anotar en la sección 9 de la spec 003 que búsqueda, filtros y orden de la Colección pasan a la 004; proponer al usuario los cambios de `CLAUDE.md` (feature 004 implementada, `lib/collectionView.ts`, `lib/journalTarget.ts`, `useCollectionView`, `ChipGroup` y la URL de la Colección) y `README.md` si procede; marcar spec, plan y tareas con su estado final (con `/sdd-verify`). _Verif.: revisión de los documentos y aprobación del usuario para `CLAUDE.md`._

## Cobertura de los criterios de aceptación

| Criterio                                              | Tareas                  |
| ----------------------------------------------------- | ----------------------- |
| 1 Un botón por tarjeta, nada más clicable             | B4                      |
| 2 Abre en la entrada, con foco y anuncio              | B2, B3, B4, B5          |
| 3 Sin animación de portada                            | B2                      |
| 4 No se reabre al recargar o volver                   | B3                      |
| 5 Destino sin entrada o desconocido                   | B1, B2, B3              |
| 6 Búsqueda por título                                 | C3, F1                  |
| 7 Filtro por estado y "Sin entrada"                   | C3, F1                  |
| 8 Filtro por género                                   | C1, C3, F1              |
| 9 Combinación de filtros                              | C3                      |
| 10 Órdenes                                            | C4, F1                  |
| 11 Panel plegable                                     | E2, G4                  |
| 12 Recuento en el botón                               | C1, E2                  |
| 13 Panel abierto con filtros en la URL                | D1, E2, F3              |
| 14 Contador anunciado                                 | E2, F1                  |
| 15 Vacío "Ningún juego coincide"                      | F2                      |
| 16 "Limpiar filtros"                                  | E2, F2                  |
| 17 Estado en la URL                                   | C2, D1, F3              |
| 18 "Atrás" conserva los filtros                       | F3                      |
| 19 Parámetros desconocidos                            | C2, D1, F3              |
| 20 Reflejo tras escribir                              | F3                      |
| 21 Colección vacía                                    | F1                      |
| 22 Teclado, foco y responsive                         | E1, E2, G4, G5          |
| 23 `typecheck`, `lint`, `test`, `build`, sin cambios en `services/` ni `contracts`, textos en i18n | A1, G1, G3 |
