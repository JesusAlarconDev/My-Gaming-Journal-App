# 004 — Navegar y encontrar en la Colección · Spec

- **Estado:** Implementada
- **Fase:** 2 — Core Journal Experience

## 1. Objetivo

Cerrar el circuito **Colección ↔ Diario** y hacer que la Colección se pueda **consultar, filtrar y organizar**, como pide el PRD (sección 5.2): pulsar el botón de un juego que ya tiene entrada abre el libro en esa entrada, y la Colección gana búsqueda por título, filtros por estado y por género, y orden. Los filtros viven en un panel plegable y su estado vive en la URL.

## 2. Contexto

- El PRD dice que la Colección "debe permitir consultar, filtrar y organizar los videojuegos" y que "puede consultar su colección y filtrar sus juegos" es un indicador de éxito (secciones 5.2 y 8). Hoy solo se ve.
- La 003 dejó explícitamente fuera "índice, búsqueda o filtros del diario o de la Colección" (su sección 9) y mantuvo la Colección **como estaba**: todos los juegos del catálogo, con o sin entrada, de forma **provisional**. Esta feature no cambia esa decisión.
- Hoy cada Polaroid de la Colección muestra el estado y la valoración si hay entrada. Si **no** hay entrada, tiene el botón "Escribir entrada", que navega a `/journal` con el estado de navegación `newEntryGameId` y abre el libro en la página nueva. Si **sí** hay entrada, la tarjeta no tiene ninguna acción: es el hueco que cierra esta spec.
- El libro ya sabe abrirse directamente en una posición (la página nueva) y moverse a la entrada de un juego (`goToEntry`, usado por "Ir a su entrada" del buscador de la 003). `JournalPage` lee el estado de navegación en el primer render y lo borra, para que recargar o volver atrás no repita la apertura.
- La Colección tiene unos 19-31 juegos mock con unos 12 géneros distintos, y crece con cada entrada o juego propio que escribe el usuario. Con ese tamaño no hace falta paginar: la paginación real será del servidor con el backend (fase 3).
- Frontend-first (ADR-001): la lógica de filtrar y ordenar no necesita servicios nuevos; trabaja sobre la colección que ya entrega `useLibrary`.

### Decisiones confirmadas

| Tema                       | Decisión                                                                                                                                                               | Motivo                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Alcance                    | Abrir la entrada desde la Colección (A) + búsqueda, filtros y orden en la Colección (B), en una sola spec                                                              | Se complementan: "navegar y encontrar"                                                              |
| Paginación                 | Fuera de alcance; se hará con el backend                                                                                                                               | Con ~30 juegos y filtros no hace falta; la paginación real será del servidor                        |
| Estado de la vista         | Búsqueda, filtros y orden en la **URL** de `/collection`                                                                                                               | "Atrás" y recarga conservan lo elegido; `page` encajará después                                     |
| Cómo viaja el destino      | **Estado de navegación** (como `newEntryGameId`), no parámetro en la URL                                                                                               | Ya existe el mecanismo; se gasta al leerlo y recargar no reabre la entrada                          |
| Dónde se pulsa             | **Un botón por tarjeta**: "Escribir entrada" si no hay entrada, "Ver en el diario" si la hay. La tarjeta o la imagen **no** son clicables                              | Respuesta del usuario; una sola acción por tarjeta, sin controles anidados                          |
| Índice del diario          | **Fuera de alcance**: será otra spec                                                                                                                                   | Respuesta del usuario; esta feature trata de la Colección                                           |
| Estado y orden             | **Chips** (un grupo de opciones excluyentes con aspecto de chip)                                                                                                       | Respuesta del usuario; se ven de un vistazo con pocas opciones                                      |
| Género                     | **`select`** con "Todos los géneros" y los géneros presentes en la Colección                                                                                           | Los géneros crecen con los juegos propios y el proveedor externo; una fila de chips no escalaría    |
| Panel de filtros           | Estado, orden y género van en un **panel plegable** con el botón "Ver todos los filtros"; la búsqueda, el contador y "Limpiar filtros" quedan siempre visibles         | Respuesta del usuario; evita tres filas de controles fijas                                          |
| Opciones de orden          | Predeterminado, Título (A–Z), Título (Z–A), Mejor valorados y Más recientes                                                                                            | Respuesta del usuario                                                                               |
| "Sin entrada"              | Una opción más del filtro de estado                                                                                                                                    | Un solo filtro                                                                                      |
| Imágenes                   | Fuera de alcance; se tratan con el backend o en una spec posterior                                                                                                     | Respuesta del usuario                                                                               |

## 3. User stories

- Como jugador, quiero pulsar "Ver en el diario" en un juego de mi Colección que ya tiene entrada y que el libro se abra en esa entrada, para leer o editar lo que escribí sin buscarla página a página.
- Como jugador, quiero buscar un juego por su título en la Colección, para encontrarlo sin recorrer toda la cuadrícula.
- Como jugador, quiero ver solo los juegos con un estado concreto (por ejemplo "Jugando" o "Pendiente"), o solo los que aún no tienen entrada.
- Como jugador, quiero ver solo los juegos de un género.
- Como jugador, quiero ordenar la Colección por título, por valoración o por lo más reciente.
- Como jugador, quiero tener los filtros recogidos y abrirlos solo cuando los necesito, sin perder de vista que hay alguno activo.
- Como jugador, quiero que al volver atrás desde el diario o recargar la página mi búsqueda, filtros y orden sigan ahí.
- Como jugador, quiero limpiar todos los filtros de un solo gesto y saber cuántos juegos veo.
- Como jugador con teclado o lector de pantalla, quiero buscar, filtrar, ordenar y abrir una entrada sin ratón, y que el cambio del número de resultados se anuncie.

## 4. Requisitos funcionales

**RF-1 Abrir la entrada desde la Colección.** Cada Polaroid de un juego **con entrada** muestra un botón **"Ver en el diario"** (nombre accesible con el título del juego, como "Escribir entrada"), con el mismo estilo que "Escribir entrada". Los juegos **sin entrada** conservan "Escribir entrada" (RF-11 de la 003). Toda tarjeta tiene **exactamente una acción**; la tarjeta y la imagen no son clicables. **Cambio posterior (005):** cada tarjeta tiene una sola acción **principal**; además lleva un botón de menú "⋯" con "Eliminar juego" (ver la spec `005-delete-entries-games`).

**RF-2 Apertura del libro en una entrada.** Al pulsar "Ver en el diario" se navega a `/journal` con un **estado de navegación** que indica el juego, como ya hace "Escribir entrada". El libro aparece **ya abierto**, sin animación de abrir la portada, en la **primera página** de esa entrada; el foco va al encabezado de la entrada y se anuncia dónde está el lector ("Entrada N de M…", como al navegar con "Ir a su entrada"). Si el destino no corresponde a ninguna entrada (juego sin entrada o desconocido), el libro se comporta como siempre (portada cerrada). El destino se usa **una sola vez**: recargar `/journal` o volver con "Atrás" no vuelve a abrir esa entrada.

**RF-3 Búsqueda por título.** La Colección tiene un campo de **búsqueda por título** con etiqueta visible, siempre visible (fuera del panel plegable). Filtra mientras se escribe, por coincidencia de **subcadena**, **sin distinguir mayúsculas, minúsculas ni acentos** y **ignorando espacios** al principio y al final. Un campo vacío o solo con espacios no filtra.

**RF-4 Filtro por estado.** Un grupo de **chips** (opciones excluyentes) permite elegir: **Todos** (valor por defecto), cada uno de los cinco estados de juego (`playing`, `completed`, `backlog`, `abandoned`, `on_hold`, con sus textos actuales) o **Sin entrada**. Un estado muestra solo los juegos cuya entrada tiene ese estado.

**RF-5 Filtro por género.** Un `select` permite elegir **"Todos los géneros"** (valor por defecto) o uno de los géneros que existen en la Colección, ordenados alfabéticamente sin distinguir acentos y sin repetidos. Un género muestra los juegos que lo **incluyen** entre sus `genres` (un juego con varios géneros aparece en cada uno). Los juegos **sin géneros** (por ejemplo, los propios) solo aparecen con "Todos los géneros". La lista de géneros se calcula a partir de la colección cargada, no está escrita a mano; el texto de cada género es el del dato.

**RF-6 Orden.** Un grupo de **chips** permite elegir:

- **Predeterminado** (valor por defecto): el orden actual de la Colección.
- **Título (A–Z)** y **Título (Z–A):** sin distinguir mayúsculas ni acentos.
- **Mejor valorados:** de mayor a menor valoración; a igual valoración, por título (A–Z). Los juegos **sin valoración** (con o sin entrada) van al final, también por título.
- **Más recientes:** de la entrada con fecha de registro (`loggedAt`) más reciente a la más antigua. Los juegos **sin entrada** van al final, por título (A–Z).

**RF-7 Combinación.** Búsqueda, filtro por estado y filtro por género se combinan con "y"; el orden se aplica sobre el resultado.

**RF-8 Panel de filtros plegable.** Estado, género y orden están dentro de un **panel plegable**, **cerrado por defecto**. Un botón lo abre y lo cierra, con el texto **"Ver todos los filtros"** (cerrado) / **"Ocultar filtros"** (abierto), y expone `aria-expanded` y `aria-controls`. Con el panel cerrado, el botón indica **cuántos filtros hay activos** (estado, género y orden distintos del valor por defecto; la búsqueda no cuenta), por ejemplo "Ver todos los filtros (2)", para que un filtro activo nunca quede oculto sin aviso. Si se llega a la Colección con filtros del panel ya en la URL (RF-11), el panel **se muestra abierto**. Abrir o cerrar el panel no se guarda en la URL.

**RF-9 Resultados.** Un texto indica **cuántos juegos se muestran** ("N de M juegos"), siempre visible y dentro de una región `aria-live="polite"` para que el cambio se anuncie. Si ningún juego cumple los filtros, se muestra un `EmptyState` específico ("Ningún juego coincide") con el botón "Limpiar filtros". Si la Colección está vacía, se mantiene el `EmptyState` actual y **no** se muestran los controles.

**RF-10 Limpiar filtros.** Mientras haya algo que no sea el valor por defecto (búsqueda, estado, género u orden), aparece el botón **"Limpiar filtros"**, siempre visible (también con el panel cerrado), que lo restablece todo y mueve el foco al campo de búsqueda.

**RF-11 Estado en la URL.** Búsqueda, estado, género y orden se guardan como parámetros de la dirección de `/collection` (`q`, `status`, `genre`, `sort`). Los valores por defecto no aparecen en la URL. Al **recargar**, **volver con "Atrás"** (por ejemplo desde el diario) o abrir la dirección directamente, la Colección se muestra con esos mismos filtros y los controles los reflejan. Un parámetro con un valor desconocido (incluido un género que no existe en la Colección) se ignora —se usa el valor por defecto— sin error. Los cambios no llenan el historial de entradas intermedias (ver Suposiciones).

**RF-12 Reflejo tras escribir.** Los resultados se calculan sobre la colección ya cargada; tras guardar una entrada en el diario y volver, la Colección y sus filtros reflejan el cambio (un juego recién valorado entra en "Mejor valorados", uno sin entrada pasa al estado que se le puso, uno nuevo con géneros aparece en el select), como ya exige RF-15 de la 003.

**RF-13 Textos.** Todos los textos nuevos (etiquetas, opciones, contador, vacío, botones) están en `lib/i18n/es.ts`. Los nombres de géneros vienen de los datos.

## 5. Requisitos no funcionales

- **Arquitectura:** el filtrado, el orden, la normalización del texto de búsqueda, el cálculo de los géneros disponibles y la lectura/escritura de los parámetros de la URL son **lógica pura en `lib/`** (testeada sin renderizar); la Colección los usa a través de un hook. Sin cambios en `services/`, `packages/contracts` ni en los datos mock; los componentes no tocan datos mock. Las funciones reciben la colección y los criterios, de modo que cuando el backend pagine y filtre en el servidor se sustituyan sin tocar la vista. Un grupo de chips reutilizable (estado y orden son dos usos) puede ir en `components/ui/`; su forma exacta se decide en el plan.
- **Accesibilidad:**
  - Búsqueda, chips, género y el botón del panel tienen etiqueta visible o accesible y se usan solo con teclado; el foco es visible.
  - Cada grupo de chips es un grupo con nombre accesible (por ejemplo "Estado", "Ordenar por") y la opción elegida se indica con algo más que el color (icono, borde o texto); el teclado permite elegir con las flechas.
  - El contador de resultados se anuncia con `aria-live="polite"` sin robar el foco.
  - El botón del panel expone `aria-expanded`/`aria-controls`; los controles ocultos no son alcanzables con Tab ni leídos por el lector de pantalla mientras el panel está cerrado.
  - "Ver en el diario" tiene nombre accesible con el título del juego; cada tarjeta mantiene una sola acción (sin controles interactivos anidados).
  - Contraste AA en todo lo nuevo; se reutilizan los pares de color ya comprobados y, si hace falta alguno nuevo, se mide (≥ 4.5:1).
  - Abrir y cerrar el panel y los cambios de chips no añaden movimiento obligatorio; cualquier transición va con `motion-safe:`. La animación de abrir la portada no se reproduce al llegar desde la Colección.
- **Responsive:** los chips se pliegan en varias líneas y la página sigue sin scroll horizontal desde 360 px.
- **Rendimiento:** el filtrado es síncrono sobre la lista en memoria; sin temporizadores de rebote (debounce) ni librerías nuevas.
- **Convenciones:** una sola `h1` (`PageHeader`) y `useDocumentTitle` se conservan; sin `<header>` dentro del contenido.

## 6. Criterios de aceptación

1. Una tarjeta de juego **con entrada** muestra el botón "Ver en el diario"; una **sin entrada**, "Escribir entrada"; ninguna tiene los dos ni ninguno. Ni la imagen ni la tarjeta son clicables. **Cambio posterior (005):** "una sola acción" pasa a ser una sola acción principal, más el menú "⋯" de la feature 005; sigue sin haber controles anidados en la acción principal.
2. Pulsar "Ver en el diario" navega a `/journal` y el libro se muestra abierto en la primera página de la entrada de ese juego, con el foco en su encabezado y el anuncio de posición.
3. El libro llega abierto sin la animación de abrir la portada, con movimiento permitido y con movimiento reducido.
4. Recargar `/journal` tras llegar así, o volver con "Atrás" desde ahí hasta la Colección y abrir el diario con la navegación normal, no reabre esa entrada.
5. Un destino que no corresponde a ninguna entrada deja el libro con la portada cerrada, sin error.
6. Escribir en la búsqueda reduce la cuadrícula a los juegos cuyo título contiene el texto, sin distinguir mayúsculas ni acentos (`zelda`, `ZELDA`, `Zélda` encuentran el mismo juego); espacios alrededor se ignoran; vaciar el campo restablece la lista.
7. El filtro por estado muestra solo los juegos con ese estado; "Sin entrada" muestra solo los que no tienen entrada; "Todos" muestra todos.
8. El select de género lista cada género de la Colección una sola vez, ordenado; elegir uno muestra los juegos que lo incluyen (también los que tienen más géneros); los juegos sin géneros solo salen con "Todos los géneros".
9. Búsqueda, estado y género se combinan con "y".
10. "Título (A–Z)" y "Título (Z–A)" ordenan por título sin distinguir mayúsculas ni acentos; "Mejor valorados" ordena de mayor a menor valoración, desempata por título y deja al final los juegos sin valoración y sin entrada; "Más recientes" ordena por `loggedAt` descendente y deja al final los juegos sin entrada, por título.
11. El panel de filtros está cerrado por defecto con el botón "Ver todos los filtros"; abrirlo muestra estado, orden y género; el botón cambia a "Ocultar filtros" y expone `aria-expanded`; con el panel cerrado, sus controles no son alcanzables con Tab.
12. Con el panel cerrado y algún filtro activo, el botón muestra cuántos hay; la búsqueda no cuenta.
13. Al abrir la Colección con filtros del panel en la URL, el panel aparece abierto y los controles los reflejan.
14. El texto "N de M juegos" refleja siempre los resultados, con el panel abierto o cerrado, y su cambio se anuncia en una región `aria-live="polite"`.
15. Sin resultados aparece el vacío "Ningún juego coincide" con "Limpiar filtros".
16. "Limpiar filtros" solo aparece si hay algo distinto del valor por defecto, está visible con el panel cerrado, lo restablece todo y deja el foco en la búsqueda.
17. Búsqueda, estado, género y orden aparecen en la URL (`?q=…&status=…&genre=…&sort=…`), sin los valores por defecto; al recargar o abrir esa dirección, los controles y la lista coinciden.
18. Volver con "Atrás" desde el diario a la Colección conserva los filtros.
19. Un parámetro desconocido (`?status=foo&sort=bar&genre=inexistente`) se ignora y la Colección se muestra con los valores por defecto, sin error.
20. Tras guardar una entrada en el diario y volver a la Colección, las tarjetas, el contador, los filtros y la lista de géneros reflejan el cambio.
21. Con la Colección vacía no aparecen controles y se mantiene el `EmptyState` actual.
22. Los grupos de chips se manejan con teclado (Tab para entrar al grupo, flechas para elegir) con foco visible; la opción elegida no se distingue solo por el color; sin scroll horizontal a 360 px.
23. `npm run build`, `lint`, `typecheck` y `test` pasan; los textos nuevos están en `lib/i18n/es.ts`; no hay cambios en `services/` ni en `packages/contracts`.

## 7. Casos límite

- Búsqueda con espacios, mayúsculas, acentos, caracteres de expresión regular (`(`, `*`, `[`) o muy larga: se trata como texto literal, sin errores.
- Búsqueda que coincide con juegos con y sin entrada; con títulos propios (sin carátula, géneros ni plataformas); con título muy largo (la tarjeta lo trunca como hoy).
- Estado "Sin entrada" cuando todos los juegos ya tienen entrada, o filtro de un estado sin ningún juego: vacío con "Limpiar filtros".
- Combinaciones sin resultado (por ejemplo, un género y un estado que no coinciden en ningún juego).
- Colección sin ningún género (todos los juegos propios): el select solo ofrece "Todos los géneros" o se muestra deshabilitado.
- Géneros con mayúsculas o acentos distintos que se escriben igual al normalizar: se tratan como uno solo.
- "Mejor valorados" con todos los juegos sin valoración, con valoraciones iguales y con juegos sin entrada. "Más recientes" con entradas con la misma fecha de registro (desempate estable por título) o sin ninguna entrada.
- Título que empieza por un número, por un acento o por un símbolo: el orden alfabético es estable y predecible.
- URL con parámetros repetidos (`?q=a&q=b`), con `q` vacío, con valores en mayúsculas, con un género que ya no existe o con codificación rara: se toma un valor razonable o el defecto, sin error.
- Panel de filtros: abrirlo con el teclado, cerrarlo con un filtro activo y limpiar los filtros con el panel cerrado.
- Cambiar filtros muy rápido mientras se escribe; pulsar "Ver en el diario" con la lista filtrada.
- Llegar a la Colección con filtros y que el juego pulsado ya no aparezca tras editar la entrada en el diario (cambió de estado): al volver, el filtro sigue y el juego puede haber salido de la lista; no es un error.
- Libro con una sola entrada, o la entrada pedida es la primera/última: abre ahí sin errores.
- Un juego con entrada y un libro con cambios sin guardar: al llegar desde la Colección el libro es nuevo y sin borrador; no hay conflicto, y salir del diario sigue protegido por la confirmación de la 003.
- `localStorage` no disponible: sin efecto, esta feature no guarda nada en él.
- Zoom de texto al 200 %: los controles y los chips no se pierden ni se solapan.
- Pantallas de 360 px: la búsqueda, el botón del panel, el contador y "Limpiar filtros" caben sin scroll horizontal; con el panel abierto, los chips se pliegan.

## 8. Dependencias

- Features 001 (shell, i18n, Design System), 002 (libro) y 003 (escritura, `goToEntry`, estado de navegación `newEntryGameId`, RF-15) implementadas.
- Reutiliza: `hooks/useLibrary`, `lib/library.ts` (`CollectionItem`), `PolaroidCard` (hueco `action`), `features/journal/JournalPage`/`JournalBook` (apertura en una posición, anuncio de posición) y los componentes `EmptyState` y `Button`/`buttonStyles`.
- **Sin dependencias nuevas** (usa `useSearchParams` de `react-router-dom`, ya instalado).
- **Sin cambios** en `services/`, `packages/contracts` ni en los datos mock; no hace falta ADR.
- **Documentación al aprobar:** actualizar la fila "Relación Collection ↔ Journal" del PRD y la sección "Pendiente de confirmar" de `data-model.md` (la relación sigue siendo provisional: el circuito queda cerrado, pero el contenido de la Colección se replanteará con el proveedor externo), anotar en la 003 (sección 9) que búsqueda, filtros y orden de la Colección pasan a la 004, y reflejar la feature en `CLAUDE.md`.
- Textos nuevos en `lib/i18n/es.ts`; estilos nuevos (chips, panel) con tokens existentes.

## 9. Fuera de alcance

Paginación y tamaño de página personalizable (se hará con el backend); filtros por plataforma, año o valoración; filtrar por varios géneros o varios estados a la vez; ordenar por tiempo jugado, año u otros criterios no listados; guardar filtros o el estado del panel entre sesiones (más allá de la URL); vistas en lista o tabla; selección múltiple o acciones masivas; eliminar juegos o entradas; subir imágenes; **índice o salto por título dentro del Diario (será otra spec)**; cambiar el significado de la Colección (juegos con entrada frente a todo el catálogo) o añadir una sección "Catálogo"; tarjeta o imagen clicables; un botón general "Añadir entrada" en la cabecera de la Colección; proveedor externo de juegos y búsqueda en línea; backend y autenticación; selector de idioma; búsqueda de texto en las reseñas.

## 10. Preguntas abiertas

Ninguna pendiente. Resueltas en la conversación (ver Decisiones confirmadas): estado de navegación para el destino; un botón por tarjeta, sin tarjeta clicable; índice del diario en otra spec; chips para estado y orden y `select` para género, dentro de un panel plegable; orden ampliado con Título (Z–A) y Más recientes; filtro por género; "Sin entrada" dentro del filtro de estado.

### Suposiciones (modificables)

1. **Historial:** los cambios de búsqueda, estado, género y orden **sustituyen** la entrada del historial (`replace`), para que "Atrás" salga de la Colección en vez de recorrer cada letra escrita.
2. **Orden predeterminado:** el actual de la Colección (el del catálogo, con los juegos propios al final), que no cambia.
3. **Apertura del libro:** llega abierto, en la primera página de la entrada, sin animación de portada, igual que al llegar a la página nueva desde la Colección en la 003.
4. **Contador:** "N de M juegos", donde M es el total de la Colección sin filtros; en singular cuando N = 1.
5. **Foco:** al llegar al diario el foco va al encabezado de la entrada (como tras guardar); al limpiar filtros va a la búsqueda; el campo de búsqueda no pierde el foco al escribir.
6. **Valoración:** "Mejor valorados" usa la valoración global de la entrada (`rating`), no las de categorías.
7. **Estados vacíos:** el texto "Ningún juego coincide" distingue el caso con filtros del caso de Colección vacía.
8. **Búsqueda fuera del panel:** el campo de búsqueda, el contador y "Limpiar filtros" están siempre a la vista; solo estado, género y orden se pliegan. La búsqueda no cuenta como "filtro activo" en el botón del panel porque ya se ve.
9. **Panel y foco:** al abrir el panel el foco se queda en el botón; al cerrarlo, también.
