# 006 — Detalle del juego · Spec

- **Estado:** Implementada
- **Fase:** 2 — Core Journal Experience

## 1. Objetivo

Dar a cada juego de la Colección su **ficha**: una página propia en `/collection/:gameId` con la información general del juego (PRD 5.3) y **una acción principal**: "Ver en el diario" si el juego tiene entrada, o "Escribir entrada" si no la tiene. Desde la ficha se puede volver a la Colección sin perder la búsqueda ni los filtros y eliminar el juego.

## 2. Contexto

- El PRD (5.3 Game Details) define la información general de un juego: nombre, portada, descripción, géneros, plataformas, fecha de lanzamiento y desarrollador. Hasta ahora ninguna vista la muestra entera: la tarjeta de la Colección solo enseña portada, título, géneros, estado y valoración.
- El modelo `Game` (`packages/contracts`) **ya tiene esos campos**, salvo la fecha completa: solo guarda `releaseYear`. Esta feature **no cambia el modelo**; muestra el año.
- `GameService.getGame(id)` ya existe. La relación juego ↔ entrada (una entrada por juego) ya la calcula `buildLibrary` (`lib/library.ts`).
- Los juegos de ejemplo tienen casi todos los campos, pero muchos no tienen `description`. Los **juegos propios** (`createGame(title)`, 003) **solo tienen título**: la ficha debe verse completa y ordenada aunque falten casi todos los datos.
- **Cambio de una decisión de la 004.** La 004 estableció que "ni la tarjeta ni su imagen son un enlace" y que cada tarjeta tiene **una sola acción principal**. Esta feature convierte el **título y la portada** de la tarjeta en un enlace a la ficha. La acción principal ("Escribir entrada" / "Ver en el diario") y el menú "⋯" (005) **no cambian**: abrir la ficha es navegar, no una segunda acción sobre el juego.
- **Cambio de una regla de la 005.** El aviso "Deshacer" (`useUndoNotice`) vive en la vista que lo usa y desaparece al cambiar de vista. Eliminar el juego desde su ficha lleva a la Colección, y el aviso tiene que aparecer allí: es una **excepción documentada** a esa regla (ver RF-7).
- La navegación al diario ya existe: `journalTargetState({ kind: 'new' | 'open', gameId })` (`lib/journalTarget.ts`), que la 004 usa desde las tarjetas.
- El estado de la Colección (búsqueda, estado, género y orden) vive en la dirección (`?q=&status=&genre=&sort=`, 004), con `parseCollectionQuery` y `collectionQueryToParams` (`lib/collectionView.ts`).
- Frontend-first (ADR-001): las vistas usan solo `services/`. No hay backend ni proveedor externo; los datos del juego siguen siendo los del mock.

### Decisiones confirmadas

| Tema                     | Decisión                                                                                                                      | Motivo                                                                                  |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Cómo se abre la ficha    | El **título y la portada** de la tarjeta enlazan a la ficha; el botón principal y el menú "⋯" se quedan                       | Respuesta del usuario; no anida controles y mantiene una sola acción principal          |
| Dirección                | **`/collection/:gameId`**, con los filtros de la Colección en la query                                                        | Respuesta del usuario; la Sidebar sigue marcando "Colección" y los filtros viajan solos |
| Datos del juego          | Portada, título, desarrollador, año, géneros, plataformas y descripción; lo que falte se indica con un texto discreto          | PRD 5.3; los juegos propios solo tienen título                                          |
| Datos de la entrada      | **Ninguno**, solo el botón "Ver en el diario" / "Escribir entrada"                                                            | Respuesta del usuario; lo personal vive en el diario                                    |
| Editar los datos         | **Fuera de alcance**                                                                                                          | Respuesta del usuario; llegarán con el proveedor externo (005, Contexto)               |
| Volver                   | "Volver a la Colección" **conserva** búsqueda, filtros y orden                                                                | Respuesta del usuario                                                                   |
| Anterior / siguiente     | **Sin flechas** entre juegos: para ver otro se vuelve a la Colección, que conserva los filtros                                 | Respuesta del usuario en la clarificación; la lógica no compensaba lo que aporta       |
| Eliminar                 | Desde la ficha, con la **misma confirmación** que el menú "⋯"; después va a la Colección y el aviso "Deshacer" aparece allí    | Respuesta del usuario                                                                   |
| Desde el diario          | En el libro, el **título del juego** de una entrada enlaza a su ficha                                                         | Respuesta del usuario                                                                   |

## 3. User stories

- Como jugador, quiero pulsar un juego de mi Colección y ver toda su información en una página propia.
- Como jugador, quiero ir desde la ficha a la entrada que ya escribí, o empezar a escribirla si aún no existe.
- Como jugador, quiero volver a la Colección y encontrarla como la dejé (búsqueda, filtros y orden).
- Como jugador, quiero eliminar un juego desde su ficha y poder deshacerlo.
- Como jugador, quiero ir desde una entrada del diario a la ficha de su juego.
- Como jugador, quiero poder guardar o compartir la dirección de una ficha y que funcione al abrirla directamente.

## 4. Requisitos funcionales

**RF-1 Ruta.** Existe la ruta `/collection/:gameId`, dentro del layout de la app. Abrirla directamente (o recargarla) muestra la ficha. La sección activa de la navegación (Sidebar y MobileNav) sigue siendo **Colección**, con `aria-current="page"`.

**RF-2 Abrir desde la Colección.** En cada tarjeta, el **título** y la **portada** son un mismo destino: la ficha de ese juego. La dirección lleva la consulta actual de la Colección (`?q=&status=&genre=&sort=`, sin los valores por defecto). El botón principal y el menú "⋯" de la tarjeta se comportan como hasta ahora. Para el teclado y los lectores de pantalla hay **un solo enlace** a la ficha por tarjeta (la portada no añade una segunda parada de foco con el mismo destino).

**RF-3 Datos del juego.** La ficha muestra:
- **Portada** grande (o el `CoverPlaceholder` si no tiene), con estética polaroid.
- **Título** como único `h1` de la vista (`PageHeader`).
- **Desarrollador**, **año de lanzamiento**, **géneros** y **plataformas** (géneros y plataformas como etiquetas).
- **Descripción**.

Cada dato que falte se muestra como **"No especificado"**, sin ocultar su etiqueta. Si faltan todos los datos opcionales (un juego propio), la ficha conserva la misma estructura, sin ningún mensaje adicional. Géneros y plataformas vacíos también dicen "No especificado" en lugar de mostrar etiquetas.

**RF-4 Acción principal.** La ficha tiene **una** acción principal:
- Si el juego **tiene entrada**: "Ver en el diario", que abre el libro en esa entrada (`journalTargetState({ kind: 'open' })`, el mismo comportamiento que desde la tarjeta).
- Si **no tiene**: "Escribir entrada", que abre la página nueva del libro con el juego elegido (`journalTargetState({ kind: 'new' })`).

La ficha no muestra ningún otro dato de la entrada (ni estado, ni valoración, ni fechas, ni reseña).

**RF-5 Volver a la Colección.** Un enlace "Volver a la Colección" lleva a `/collection` con la misma consulta con la que se llegó (o sin consulta si no había). La Colección se muestra con esa búsqueda, filtros y orden, como define la 004.

**RF-6 Eliminar juego.** Arriba a la derecha de la ficha, en la fila de "Volver a la Colección" y separado de la acción principal, hay un botón de icono (papelera, color de peligro) con nombre accesible y tooltip "Eliminar juego". Pide la **misma confirmación** que el menú "⋯" de la tarjeta (`ConfirmDialog` `destructive`, mismos textos, incluido el aviso de que también se elimina la entrada y la pista para juegos de ejemplo). Cancelar no cambia nada y devuelve el foco al botón. Confirmar elimina el juego (y su entrada) con `GameService.deleteGame`.

**RF-7 Tras eliminar.** Al eliminar, la app va a `/collection` con la consulta con la que se llegó, y **en la Colección** aparece el aviso "Deshacer" con el mismo texto, duración y comportamiento que si se hubiera eliminado desde la tarjeta (005). "Deshacer" restaura el juego y su entrada y el foco va a su tarjeta. Si eliminar falla, la app **se queda en la ficha** y muestra el aviso de error de la 005.

**RF-8 Abrir desde el diario.** En el libro, en modo lectura, el **título del juego** de la página de la entrada es un enlace a su ficha (`/collection/:gameId`, sin consulta). En la página nueva y al editar no hay enlace. Salir del libro por ese enlace respeta la protección de cambios sin guardar que ya existe. La ficha abierta así ofrece el mismo "Volver a la Colección" (sin consulta); no hay "Volver al diario": para eso están "Ver en el diario" y "Atrás" del navegador.

**RF-9 Juego no encontrado.** Si el `gameId` no existe (nunca existió o se eliminó), la ficha muestra un estado "Juego no encontrado" con un enlace "Volver a la Colección" (con la consulta, si la hay). Esa vista también tiene un único `h1`.

**RF-10 Carga y error.** Mientras carga se muestra `LoadingState`; si el servicio falla, `ErrorState`. Ninguno de los dos estados deja la vista sin `h1`.

**RF-11 Título del documento y foco.** El título de la pestaña es el título del juego (`useDocumentTitle`), o el de "Juego no encontrado". Al llegar a la ficha, el foco va a `<main>` como en el resto de rutas.

## 5. Requisitos no funcionales

- **Arquitectura:** la ficha usa solo `services/` a través de hooks; la lógica de construir las direcciones (ficha y vuelta a la Colección con su consulta) va en `lib/` (pura y testeada). No cambia `packages/contracts` ni el formato guardado (ADR-002).
- **Accesibilidad:** un `h1` por vista; sin `<header>` en el contenido; los datos como lista de descripción (`dl`) u otra estructura semántica; portada con `alt` (o `aria-hidden` si es el marcador); contraste AA en cualquier combinación nueva; foco visible.
- **Responsive:** de 360 px a escritorio, sin scroll horizontal. En móvil la portada va encima de los datos; en pantallas anchas, al lado. Títulos y descripciones largos no rompen el diseño.
- **Estética:** Cozy Scrapbook, reutilizando `PolaroidCard`/`CoverPlaceholder`, `Button`, `PageHeader` y los tokens existentes; el movimiento decorativo con `motion-safe:`.
- **Textos:** todos en `lib/i18n/es.ts`.
- **Rendimiento:** sin dependencias nuevas.

## 6. Criterios de aceptación

1. Abrir `/collection/game-stardew` directamente muestra la ficha de Stardew Valley, con la Colección marcada como sección activa (`aria-current="page"`).
2. En la Colección, pulsar el título o la portada de una tarjeta abre la ficha de ese juego; por teclado hay un solo enlace a la ficha por tarjeta.
3. Si la Colección tenía búsqueda, filtros u orden, la dirección de la ficha los lleva, y "Volver a la Colección" vuelve a mostrarlos aplicados.
4. La ficha de un juego de ejemplo completo muestra portada, título (`h1`), desarrollador, año, géneros, plataformas y descripción.
5. La ficha de un juego propio (solo título) muestra el marcador de portada y "No especificado" en cada dato que falta (desarrollador, año, géneros, plataformas y descripción), sin romper el diseño.
6. Con entrada, "Ver en el diario" abre el libro en esa entrada; sin entrada, "Escribir entrada" abre la página nueva con el juego elegido.
7. La ficha no muestra estado, valoración ni otros datos de la entrada.
8. "Eliminar juego" es un botón de icono arriba a la derecha de la ficha y pide confirmación con los mismos textos que el menú "⋯"; cancelar no elimina nada.
9. Al confirmar, la app está en la Colección (con sus filtros), el juego ya no aparece y el aviso "Deshacer" está visible; "Deshacer" devuelve el juego (y su entrada) y pone el foco en su tarjeta.
10. Si eliminar falla, la app sigue en la ficha y muestra el aviso de error.
11. En el libro, en lectura, el título del juego de una entrada lleva a su ficha; en la página nueva y al editar no es un enlace.
12. Un `gameId` inexistente muestra "Juego no encontrado" con un enlace a la Colección y un único `h1`.
13. El título de la pestaña es el del juego.
14. `build`, `lint`, `typecheck`, `test` y `prettier --check` pasan; la lógica de direcciones tiene tests unitarios.
15. Comprobación visual (usuario): la ficha es cómoda en 360 px y en ≥ 1280 px, con estética Cozy Scrapbook.

## 7. Casos límite

- **`gameId` desconocido, o juego eliminado** (también desde otra pestaña) → "Juego no encontrado" (RF-9).
- **Juego sin portada / sin ningún dato opcional** → marcador de portada y "No especificado" en cada dato (RF-3).
- **Título o descripción muy largos** → se ajustan en varias líneas, sin desbordar.
- **Muchos géneros o plataformas** → las etiquetas pasan de línea.
- **Consulta en la dirección que no incluiría al juego** (p. ej. `/collection/x?status=playing` escrita a mano) → la ficha se muestra igual; la consulta solo sirve para "Volver a la Colección".
- **Consulta desconocida o mal formada** → se ignora como en la 004 (`parseCollectionQuery`).
- **Eliminar el juego y que la Colección quede vacía** → la Colección muestra su estado vacío y el aviso "Deshacer" sigue disponible (como en la 005).
- **Salir del libro por el enlace del título con cambios sin guardar** → no ocurre: en edición no hay enlace (RF-8); el bloqueo existente cubre el resto.
- **Recargar en la ficha** → se muestra la misma ficha; un aviso "Deshacer" anterior no sobrevive (como en la 005).
- **Fallo del servicio** → `ErrorState` (RF-10).

## 8. Dependencias

- Features 001-005 implementadas (rutas, `PolaroidCard`, libro, `journalTarget`, consulta de la Colección en la dirección, eliminar con deshacer).
- **Cambios a decisiones previas** que, al aprobarse esta spec, se reflejan en la documentación:
  - 004: el título y la portada de la tarjeta pasan a ser un enlace (a la ficha).
  - 005: el aviso "Deshacer" puede viajar de la ficha a la Colección al eliminar (excepción a "desaparece al cambiar de vista").
  - `CLAUDE.md` y `prd.md` (5.2 y 5.3) se actualizan al verificar.
- No cambia el modelo de datos ni ninguna decisión de arquitectura; no requiere ADR.

## 9. Fuera de alcance

- Editar los datos de un juego (título, portada, géneros…), de ejemplo o propio.
- Mostrar en la ficha datos de la entrada (estado, valoración, fechas, horas, reseña, categorías).
- Proveedor externo de datos de juegos y fecha de lanzamiento completa (solo año).
- Juegos relacionados, recomendaciones o "juegos que podrían gustarte" en la ficha.
- Capturas, tráileres o galería del juego.
- Cambiar el estado o la valoración desde la ficha.
- Enlaces a la ficha desde el Dashboard o el Perfil.
- Flechas o atajos para pasar al juego anterior o siguiente desde la ficha (se descartó en la clarificación; podría ser una feature futura).

## 10. Preguntas abiertas

Ninguna. *(Detalle técnico que decide el plan: cómo viaja el aviso "Deshacer" de la ficha a la Colección, p. ej. por estado de navegación o con un aviso compartido en el layout.)*

### Decisiones de la clarificación

| Pregunta                               | Decisión                                                                     | Motivo                                                                        |
| -------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Flechas anterior / siguiente           | **Se quitan** de esta feature                                                | Respuesta del usuario; para ver otro juego se vuelve a la Colección           |
| Texto para los datos ausentes          | **"No especificado"** en cada campo, sin mensaje adicional                   | Respuesta del usuario, al estilo de Steam                                     |
| Ubicación de "Eliminar juego"          | **Icono de papelera arriba a la derecha**, en la fila de "Volver"          | Respuesta del usuario tras ver la ficha: el botón al final no quedaba bien  |
| Volver desde una ficha abierta del diario | Solo **"Volver a la Colección"**; al diario se vuelve con "Ver en el diario" o "Atrás" | Respuesta del usuario; la ficha forma parte de la Colección          |
