# 005 — Eliminar entradas y juegos · Spec

- **Estado:** Implementada
- **Fase:** 2 — Core Journal Experience

## 1. Objetivo

Completar el CRUD de la aplicación permitiendo **eliminar**: una **entrada del diario**, desde el propio libro, y un **juego de la Colección**, desde un menú en su tarjeta. Las dos acciones piden una confirmación accesible, se pueden **deshacer** durante unos segundos, funcionan con los juegos de ejemplo y con los propios, y se conservan al recargar.

## 2. Contexto

- La 003 dejó "Eliminar entradas o juegos" y "deshacer/rehacer" fuera de alcance (sección 9) y la 004 repitió lo de eliminar (sección 9). Hoy el usuario puede **crear** (003) y **leer** (001, 002, 004) entradas y juegos, y **editar** entradas (003), pero no borrar nada: un error o un juego de prueba se queda para siempre, salvo que se restauren todos los datos de ejemplo desde Perfil.
- El PRD pide en el MVP "creación y edición de entradas" y, como indicador de éxito, poder "registrar y editar una entrada sin dificultad". Esta feature cierra el ciclo de vida de los datos antes del backend.
- Regla de producto confirmada: **una única entrada por videojuego**. Borrar la entrada deja al juego como "Sin entrada" y permite escribirla de nuevo.
- La Colección muestra **todo el catálogo mock** (unos 31 juegos de ejemplo) **más** los juegos propios del usuario (003, RF-14). Eliminar "un juego" significa quitarlo de esa lista, sea de ejemplo o propio.
- **Los datos de un juego** (título, géneros, plataformas, año, carátula) **deben venir del proveedor externo** (PRD 5.3), que se tratará en una feature propia. Por eso esta feature solo **elimina** juegos y no los edita; un juego propio es solo un título provisional. Cuando exista el proveedor, "eliminar un juego" probablemente pasará a significar "quitarlo de mi colección" sin tocar el catálogo externo, y esta decisión se replanteará entonces.
- El servicio mock guarda en `localStorage` una instantánea con `entries` y `customGames` (ADR-002, `services/mock/store.ts`, clave `game-journal:v1`). Los juegos de ejemplo salen del código, no de la instantánea: para que un juego de ejemplo eliminado **siga eliminado** tras recargar hay que guardar también cuáles se han quitado. Es un cambio del formato guardado, no de los contratos.
- La 004 estableció que cada tarjeta tiene **una sola acción** ("Escribir entrada" o "Ver en el diario"). Esta feature añade una acción secundaria y destructiva a través de un **menú "⋯"**, de modo que la acción principal sigue siendo una sola y la regla se matiza (ver Dependencias).
- Frontend-first (ADR-001): los componentes usan solo `services/`; los métodos devuelven `Promise` y el mock devuelve copias. No hay backend ni autenticación.

### Decisiones confirmadas

| Tema                         | Decisión                                                                                                                       | Motivo                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Alcance                      | Eliminar **entradas** y **juegos** en una sola spec                                                                            | Petición del usuario: completar el CRUD                                                                |
| Qué juegos se eliminan       | **Cualquiera**, también los de ejemplo                                                                                         | Respuesta del usuario; el mock recuerda los quitados y "Restaurar datos de ejemplo" los devuelve       |
| Juego con entrada            | La entrada **se elimina con el juego** (en cascada), y la confirmación lo avisa                                                | Respuesta del usuario; evita entradas huérfanas                                                        |
| Entrada eliminada            | El **juego se queda** en la Colección como "Sin entrada"                                                                       | Respuesta del usuario; borrar la entrada y borrar el juego son acciones distintas                      |
| Dónde se elimina una entrada | En el **libro**, con una papelera junto al lápiz de editar en cada página con entrada                                          | Respuesta del usuario; el libro es donde viven las entradas                                            |
| Eliminar desde la edición    | **No**: la papelera solo aparece en lectura; para salir de una edición se cancela, como hoy                                    | Respuesta del usuario                                                                                  |
| Dónde se elimina un juego    | **Menú "⋯" en cada tarjeta** de la Colección                                                                                   | Respuesta del usuario, entre modo "Gestionar", menú y botón visible; mantiene una sola acción principal |
| Deshacer                     | **Sí**, para entradas y juegos, con un aviso "Deshacer" tras eliminar                                                          | Respuesta del usuario; sustituye la exclusión de "deshacer" de la 003 para este caso                   |
| Datos de un juego            | Vienen del **proveedor externo**; editarlos queda fuera de alcance hasta esa feature                                           | Respuesta del usuario                                                                                  |
| Confirmación y deshacer      | Se mantienen **ambas**: confirmación previa y "Deshacer" después                                                               | Respuesta del usuario en la clarificación                                                              |
| Aviso de deshacer            | Dura **10 segundos**, con pausa si tiene foco o puntero encima, y desaparece al cambiar de vista o recargar                    | Respuesta del usuario en la clarificación                                                              |
| Significado con el proveedor | Con el proveedor externo, "eliminar un juego" pasará a ser **"quitar de mi colección"**, sin tocar el catálogo externo         | Respuesta del usuario en la clarificación; se replanteará en la feature del proveedor                  |

## 3. User stories

- Como jugador, quiero eliminar una entrada que ya no quiero conservar, directamente desde su página del libro.
- Como jugador, quiero que el juego de una entrada eliminada siga en mi Colección, para poder escribir otra entrada más adelante.
- Como jugador, quiero quitar un juego de mi Colección (uno que añadí por error o que no me interesa), sea de los de ejemplo o de los míos.
- Como jugador, quiero que, si el juego tiene entrada, se me avise de que también se borrará, para no perder mi reseña sin darme cuenta.
- Como jugador, quiero que un clic accidental no borre nada: debo confirmar siempre.
- Como jugador, quiero poder **deshacer** una eliminación durante unos segundos, y recuperar así la entrada o el juego tal como estaban.
- Como jugador, quiero que lo eliminado siga eliminado al recargar, y poder recuperar los datos de ejemplo con "Restaurar datos de ejemplo".
- Como jugador con teclado o lector de pantalla, quiero abrir el menú, confirmar, cancelar o deshacer y saber qué ha pasado, sin ratón.
- Como desarrollador, quiero que eliminar y deshacer sean operaciones de servicio (`Promise`) para sustituir el mock por HTTP sin tocar las vistas.

## 4. Requisitos funcionales

**RF-1 Papelera en el libro.** Cada página con entrada, en **modo lectura**, muestra un botón con forma de papelera, nombre accesible **"Eliminar esta entrada"**, junto al lápiz de editar de la 003 (RF-8), visualmente distinto de él, sin tapar la X de cerrar ni el lápiz flotante. No aparece en la página nueva ni en modo edición: eliminar solo se ofrece cuando no hay nada a medio escribir (una acción a la vez, como en la 003). Para salir de una edición se usa "Descartar", como hasta ahora.

**RF-2 Confirmación de la entrada.** Pulsar la papelera abre una **confirmación accesible** (diálogo) con el título del juego y un texto que explica qué se elimina (valoración, reseña, categorías, fechas y tiempo jugado), que **el juego seguirá en la Colección** y que se podrá deshacer durante unos segundos. Tiene dos botones: **"Eliminar entrada"** (de aspecto destructivo) y **"Cancelar"**. El foco inicial va a "Cancelar". Esc o "Cancelar" cierran sin eliminar y devuelven el foco a la papelera.

**RF-3 Resultado en el libro.** Al confirmar, la entrada desaparece y el libro muestra, **sin animación de pasar página**, la **entrada anterior** (cronológicamente) o, si era la primera, la **siguiente**. Si no quedan entradas, el libro muestra el estado vacío de la 002. El indicador "Entrada N de M" se actualiza, el foco va al encabezado de la entrada mostrada (o al estado vacío) y aparece el aviso de deshacer de RF-9 que anuncia con `aria-live="polite"` **"Entrada eliminada: {juego}"**. El juego sigue en la Colección como "Sin entrada".

**RF-4 Menú de la tarjeta.** Cada Polaroid de la Colección muestra, además de su acción principal (que no cambia: "Escribir entrada" o "Ver en el diario"), un **botón de menú "⋯"** con nombre accesible **"Más acciones de {título}"**, que abre un menú con la opción **"Eliminar juego"**. El menú se maneja con teclado (Intro/Espacio abre; flechas mueven; Esc cierra y devuelve el foco al botón "⋯"; Tab o un clic fuera lo cierran), expone `aria-expanded` y se cierra al elegir una opción. El botón "⋯" se muestra en **todas** las tarjetas, sean de ejemplo o propias, y tiene un objetivo táctil suficiente en móvil. La tarjeta y la imagen siguen sin ser clicables.

**RF-5 Confirmación del juego.** Elegir "Eliminar juego" abre una confirmación accesible con el título del juego, con "Eliminar juego" y "Cancelar" (foco inicial en "Cancelar"; Esc cancela y devuelve el foco al botón "⋯"). Indica que se podrá deshacer durante unos segundos.

- Si el juego **no tiene entrada**: explica que el juego se quitará de la Colección.
- Si el juego **tiene entrada**: avisa de forma clara de que **también se eliminará su entrada del diario** (con su valoración y reseña).
- Para un juego **de ejemplo** añade que también se puede recuperar con "Restaurar datos de ejemplo" en Perfil.

**RF-6 Resultado en la Colección.** Al confirmar, la tarjeta desaparece sin recargar, el contador "N de M juegos" y la lista de géneros disponibles se recalculan, y aparece el aviso de deshacer de RF-9 que anuncia **"«{título}» eliminado de tu Colección"** (y, si tenía entrada, que también se eliminó su entrada). Los filtros, la búsqueda y el orden de la URL se conservan. El foco pasa al botón principal de la **tarjeta siguiente** (o la anterior si era la última); si no queda ninguna tarjeta visible, al campo de búsqueda o al `EmptyState` correspondiente.

**RF-7 Servicios.** Los servicios exponen operaciones para **eliminar una entrada** y **eliminar un juego**, y las contrarias para **deshacerlas**, siempre como `Promise`:

- Eliminar una entrada la quita; el juego no se toca. Un identificador desconocido lanza un `ServiceError` de código `not_found`.
- Eliminar un juego lo quita del catálogo visible y **elimina también su entrada, si existe**, como una sola operación (la cascada la hace cumplir el servicio, no solo la interfaz). Un identificador desconocido lanza `not_found`.
- Tras eliminar, `listGames`, `getGame` y `listEntries` no devuelven lo eliminado.
- **Deshacer** devuelve a la aplicación **exactamente lo eliminado**: la entrada con el mismo `id`, los mismos datos y la misma fecha de registro (el orden del libro no cambia); o el juego con su entrada, si la tenía, en una sola operación. Si el juego era de ejemplo, vuelve a ser el de ejemplo. Deshacer rechaza con un error identificable cuando ya no es posible: ya existe una entrada para ese juego (`duplicate_entry`), el juego de la entrada ya no existe (`not_found`) o ya existe un juego con ese título creado después (código a fijar en el plan).
- Los componentes nunca tocan `localStorage` ni los datos mock. Cómo se transmite lo eliminado a la operación de deshacer (por ejemplo, con la copia que devolvió la eliminación) se decide en el plan.

**RF-8 Persistencia.** El servicio mock **conserva lo eliminado** al recargar: las entradas eliminadas, los juegos propios eliminados y los juegos de ejemplo eliminados. Para estos últimos la instantánea guardada recuerda cuáles se quitaron. Deshacer actualiza la instantánea. El resultado sigue siendo "datos de ejemplo + cambios del usuario" (ADR-002). Los datos guardados antes de esta feature **siguen siendo legibles** (ver Suposiciones); si `localStorage` no está disponible, está lleno o es ilegible, la app sigue funcionando en memoria con el aviso no bloqueante de la 003 y la eliminación vale mientras la página siga abierta.

**RF-9 Aviso para deshacer.** Tras eliminar una entrada o un juego aparece un **aviso no bloqueante** con el texto de lo eliminado y un botón **"Deshacer"**.

- Es accesible: se anuncia con `aria-live="polite"`, el botón se alcanza con teclado, tiene foco visible y puede cerrarse (botón de cerrar). No roba el foco.
- Permanece visible **10 segundos** y **no se cierra mientras el puntero o el foco estén sobre él** (al retirarlos, vuelve a contar los 10 segundos).
- Solo se puede deshacer **la última eliminación**: eliminar otra cosa sustituye el aviso y deja la anterior como definitiva.
- El aviso pertenece a la vista donde se eliminó: si el usuario cambia de vista, o recarga la página, desaparece y la eliminación pasa a ser definitiva.
- No tapa la barra inferior de navegación ni el lápiz flotante en móvil.

**RF-10 Resultado de deshacer.** Al pulsar "Deshacer":

- **Entrada:** vuelve a su lugar del libro, el libro pasa a ella (sin animación de pasar página), el foco va a su encabezado y se anuncia **"Entrada restaurada: {juego}"**. Si el libro estaba vacío, sale del estado vacío.
- **Juego:** su tarjeta vuelve a la Colección en su sitio según el orden y los filtros vigentes (puede no verse si un filtro lo excluye), el contador y los géneros se recalculan y se anuncia **"«{título}» restaurado en tu Colección"** (y, si tenía entrada, que también se restauró su entrada). El foco vuelve a su botón principal si es visible.
- Si el servicio rechaza el deshacer (RF-7), se muestra un mensaje no bloqueante que explica por qué ya no se puede, y el aviso desaparece.
- El aviso desaparece tras deshacer y no se puede deshacer dos veces.

**RF-11 Restaurar datos de ejemplo.** "Restaurar datos de ejemplo" (003, RF-13) también **recupera los juegos y las entradas de ejemplo eliminados** y vuelve a dejar los datos iniciales. La confirmación de Perfil menciona que se recuperarán los juegos eliminados.

**RF-12 Reflejo en el resto de la app.** Tras eliminar o deshacer, **Inicio, Colección, Perfil y el libro** reflejan el cambio sin recargar la página: últimas entradas, estadísticas (juegos, jugando ahora, valoración media…), estado y valoración de cada juego y el buscador de juegos de la página nueva (un juego eliminado deja de sugerirse; un juego de ejemplo eliminado puede volver a crearse como juego propio nuevo, no se "resucita").

**RF-13 Errores.** Si el servicio falla al eliminar, no desaparece nada: se muestra un **mensaje de error no bloqueante** y la acción se puede reintentar. Mientras se elimina, el botón de confirmar se deshabilita para que un doble clic o Intro repetido no elimine dos veces; lo mismo para "Deshacer".

**RF-14 Destinos de navegación obsoletos.** Si `/journal` llega con un destino (`openEntryGameId`, `newEntryGameId`) que apunta a un juego o una entrada que ya no existe, el destino se ignora y el libro se comporta como siempre, sin error (como un destino desconocido en la 004, RF-2).

**RF-15 Textos.** Todos los textos nuevos (botones, nombres accesibles, diálogos, avisos, anuncios, errores) están en `lib/i18n/es.ts`.

## 5. Requisitos no funcionales

- **Arquitectura:** el servicio (interfaces en `services/types.ts` y mock en `services/mock`) gana las operaciones de eliminar y deshacer de entradas y juegos; la cascada y el recuerdo de los juegos de ejemplo eliminados viven en `services/mock` (`store.ts` es el único que toca `localStorage`); la lógica de qué entrada se muestra tras eliminar (anterior o siguiente), el foco y el ciclo de vida del aviso de deshacer (un solo aviso, tiempo, desaparición al cambiar de vista) van en `lib/` o en hooks, no en los componentes visuales. `useLibrary` expone `reload()` sin pasar por `loading` (así el libro y la Colección no se desmontan). Se reutiliza el diálogo de confirmación de la 003 si encaja; si hace falta generalizarlo, se decide en el plan. El aviso de deshacer es una pieza nueva del Design System (`components/ui/`) con segundo uso real (libro y Colección). Sin cambios en `packages/contracts`.
- **Accesibilidad:**
  - Las dos confirmaciones atrapan el foco, se cierran con Esc, tienen nombre y descripción accesibles, y devuelven el foco al origen; el foco inicial está en la opción **segura** ("Cancelar").
  - La papelera y el botón "⋯" tienen nombre accesible con el contexto (título del juego), foco visible, contraste ≥ 3:1 y objetivo táctil suficiente; el menú cumple el patrón de botón de menú (teclado, `aria-expanded`, Esc).
  - El aviso de deshacer es operable con teclado, se anuncia sin robar el foco, **no desaparece mientras tiene foco o puntero encima** y dura lo bastante para que un usuario de teclado o lector de pantalla llegue a él (WCAG 2.2.1); se puede cerrar.
  - El color no es el único indicador de "acción destructiva" (texto e icono).
  - Contraste AA (≥ 4.5:1) en todo lo nuevo; si el aspecto destructivo necesita un color nuevo (por ejemplo, un rojo desaturado a juego con la paleta), se mide y se añade a `styles.css` con test de contraste.
  - Sin movimiento obligatorio; cualquier transición con `motion-safe:` (el aviso aparece sin animación con movimiento reducido).
- **Responsive:** de 360 px a escritorio; el menú no desborda el borde de la pantalla ni provoca scroll horizontal; la papelera no tapa la X ni el lápiz en el libro de una sola página; el aviso cabe en 360 px.
- **Rendimiento:** eliminar es síncrono en la interfaz tras la respuesta del servicio; sin librerías nuevas.
- **Dependencias:** ninguna nueva (menú, diálogo y aviso con HTML y la plataforma); cualquier excepción se justifica en el plan.
- **Convenciones:** una sola `h1` por vista y `useDocumentTitle` se conservan; sin `<header>` dentro del contenido.
- **Estética:** Cozy Scrapbook; la acción destructiva se distingue sin ser estridente.

## 6. Criterios de aceptación

1. Cada página del libro con entrada, en lectura, muestra la papelera "Eliminar esta entrada" junto al lápiz de editar; en la página nueva y en modo edición no aparece. No tapa la X de cerrar ni el lápiz flotante en 360 px.
2. Pulsarla abre una confirmación con el título del juego y el aviso de que el juego seguirá en la Colección y de que se podrá deshacer; el foco está en "Cancelar"; Esc o "Cancelar" cierran sin eliminar y devuelven el foco a la papelera.
3. Confirmar elimina la entrada: el libro muestra la anterior (o la siguiente si era la primera) sin animación, el indicador "Entrada N de M" es correcto, el foco va al encabezado de la entrada mostrada y se anuncia "Entrada eliminada: {juego}" con el aviso "Deshacer".
4. Eliminar la única o la última entrada que queda deja el libro vacío de la 002, con el lápiz "Nueva entrada" disponible.
5. Tras eliminar una entrada, su juego sigue en la Colección como "Sin entrada" con el botón "Escribir entrada", y se puede escribir una entrada nueva para él.
6. Cada tarjeta de la Colección tiene su acción principal y un botón "⋯" con nombre "Más acciones de {título}"; el menú tiene "Eliminar juego"; se abre y se cierra con teclado y con Esc, y devuelve el foco al "⋯".
7. Eliminar un juego sin entrada pide confirmación; eliminar uno con entrada pide confirmación y avisa de que también se eliminará su entrada; en un juego de ejemplo se menciona "Restaurar datos de ejemplo".
8. Confirmar elimina la tarjeta sin recargar, actualiza el contador y la lista de géneros, conserva búsqueda, filtros y orden, anuncia el resultado, muestra el aviso "Deshacer" y mueve el foco a la tarjeta siguiente (o la anterior; o a la búsqueda si no queda ninguna).
9. Eliminar un juego con entrada elimina también su entrada: el libro, Inicio y Perfil ya no la muestran.
10. Se pueden eliminar juegos de ejemplo y juegos propios.
11. "Deshacer" tras eliminar una entrada la devuelve con los mismos datos, `id` y fecha de registro, en el mismo lugar del libro, y el libro pasa a ella con el foco en su encabezado y el anuncio "Entrada restaurada".
12. "Deshacer" tras eliminar un juego lo devuelve a la Colección; si tenía entrada, la devuelve también; si era de ejemplo, vuelve a ser el de ejemplo.
13. El aviso de deshacer se anuncia sin robar el foco, es operable con teclado, no se cierra mientras tiene foco o puntero encima, solo permite deshacer la última eliminación, y desaparece al cambiar de vista, al recargar o tras deshacer.
14. Si deshacer ya no es posible (por ejemplo, se escribió una nueva entrada para el mismo juego mientras el aviso estaba visible), se muestra un mensaje no bloqueante y no se pierde ni se duplica nada.
15. Tras recargar la página, lo eliminado (entradas, juegos propios y juegos de ejemplo) sigue eliminado.
16. "Restaurar datos de ejemplo", tras confirmar, devuelve los juegos y entradas de ejemplo eliminados y quita lo creado por el usuario.
17. Inicio, Colección, Perfil y el libro reflejan las eliminaciones y los deshacer sin recargar (estadísticas, últimas entradas, estado y valoración de cada juego).
18. En la página nueva, un juego eliminado ya no aparece en el buscador; un juego de ejemplo eliminado puede añadirse de nuevo como juego propio con "Añadir «título» como juego nuevo".
19. Los servicios de eliminar rechazan un identificador desconocido con `not_found`; eliminar un juego con entrada elimina las dos cosas; eliminar una entrada no toca el juego; los de deshacer devuelven lo eliminado tal cual y rechazan los casos imposibles con un error identificable.
20. Si el servicio falla al eliminar o al deshacer, no se pierde nada, se muestra un error no bloqueante y se puede reintentar; el doble clic en confirmar o en "Deshacer" no actúa dos veces.
21. Un destino de navegación (`openEntryGameId` o `newEntryGameId`) que apunta a algo eliminado se ignora sin error.
22. Con `localStorage` no disponible o corrupto, eliminar y deshacer funcionan en memoria con el aviso no bloqueante de la 003.
23. Todo (abrir el menú, eliminar un juego, eliminar una entrada, confirmar, cancelar, deshacer) se puede hacer solo con teclado, con foco visible y anuncios; los diálogos atrapan el foco.
24. Ningún componente importa datos mock ni toca `localStorage`; los textos nuevos están en `lib/i18n/es.ts`; no hay cambios en `packages/contracts`.
25. `npm run build`, `lint`, `typecheck` y `test` pasan, con tests de los servicios (eliminar, cascada, `not_found`, deshacer, conflictos de deshacer, persistencia y restauración, almacenamiento ilegible), de la lógica de qué entrada se muestra tras eliminar y del ciclo de vida del aviso, y de los flujos principales de las vistas (libro, Colección, Perfil).

## 7. Casos límite

- Eliminar la **única** entrada, la **primera**, la **última** o una intermedia del libro; la entrada que se estaba viendo en una sola página (< 720 px) o en doble página.
- Eliminar un juego con entrada cuyo libro se está viendo en otra pestaña o ventana (no se sincroniza: gana la última escritura; el servicio responde `not_found` si ya no existe y la interfaz se actualiza con un mensaje no bloqueante).
- Eliminar el último juego de la Colección: aparece el `EmptyState` actual de Colección vacía y desaparecen los controles de la 004; "Deshacer" lo devuelve.
- Eliminar un juego con la lista filtrada (por ejemplo, el único del género elegido): el filtro de género que ya no existe en la Colección se ignora según la 004 (RF-11) y se muestra la lista sin él; al deshacer, el género vuelve a existir y el filtro de la URL se aplica de nuevo.
- Eliminar un juego mientras hay un filtro que lo deja como único resultado: aparece el vacío "Ningún juego coincide" con "Limpiar filtros".
- Eliminar una tarjeta que es la única visible, la última de la lista o la primera: el foco no se pierde.
- Abrir el menú de una tarjeta y abrir otro a la vez: solo uno abierto; cambiar de filtro con un menú abierto lo cierra.
- Juego propio sin carátula, géneros ni plataformas: se elimina y se deshace igual.
- Eliminar un juego de ejemplo y volver a crearlo con el mismo título: se crea un juego propio nuevo (otro `id`); el de ejemplo sigue eliminado hasta restaurar o deshacer.
- **Deshacer con cambios en medio:** eliminar la entrada de un juego, escribir y guardar una entrada nueva para el mismo juego y pulsar "Deshacer" (`duplicate_entry`); eliminar un juego de ejemplo, crear uno propio con el mismo título y deshacer; eliminar un juego y, antes de deshacer, restaurar los datos de ejemplo desde Perfil (el aviso ya no existe al cambiar de vista).
- Eliminar dos cosas seguidas: el aviso muestra solo la última; la primera es definitiva.
- Empezar a escribir (página nueva o edición) con el aviso de deshacer visible: el aviso sigue disponible, y pulsar "Deshacer" lleva el libro a la entrada restaurada, por lo que pasa antes por la confirmación de cambios sin guardar de la 003 si hay algo escrito.
- Doble clic o Intro repetido en "Eliminar entrada", "Eliminar juego" o "Deshacer".
- Pulsar la papelera durante una animación del libro: se ignora, como el resto de pulsaciones.
- Llegar a `/journal` con un destino de una entrada o un juego recién eliminados (recarga, "Atrás").
- Pulsar Esc con el menú abierto y con un diálogo abierto: cierra solo lo más interno.
- Restaurar los datos de ejemplo después de eliminar juegos de ejemplo y juegos con entrada.
- `localStorage` no disponible, lleno, con JSON corrupto o de una versión anterior (RF-8).
- Zoom de texto al 200 %: el menú, el diálogo, el aviso y la papelera no se pierden ni se solapan.
- Pantallas de 360 px: el menú de la tarjeta y el aviso caben dentro de la pantalla.

## 8. Dependencias

- Features 001 (shell, servicios, i18n, Design System), 002 (libro), 003 (escritura, diálogo de confirmación, `ServiceError`, persistencia local, aviso de almacenamiento, "Restaurar datos de ejemplo") y 004 (Colección con filtros, estado de navegación) implementadas.
- **Cambios en la 004 al aprobar:** su "una sola acción por tarjeta" (RF-1, criterio 1) pasa a ser "una sola **acción principal** por tarjeta, más el menú ‹⋯›". Se anotará como "Cambio posterior (005)" en la 004, y se revisarán los tests que cuentan botones por tarjeta.
- **Cambios en la 003 al aprobar:** su sección 9 ("Eliminar entradas o juegos" y "deshacer/rehacer" fuera de alcance) queda cubierta aquí para eliminar y deshacer eliminar, y RF-13 (restaurar datos) incluye lo eliminado.
- **Cambios en servicios:** `JournalService` y `GameService` ganan eliminar y deshacer (`services/types.ts`); la implementación mock se amplía en `services/mock`; `createMockServices` y su almacenamiento falso siguen funcionando para los tests.
- **Formato guardado:** la instantánea de `store.ts` guarda además los juegos de ejemplo eliminados. Cómo se versiona o se mantiene compatible con los datos ya guardados se decide en el plan (ver Suposiciones).
- **`packages/contracts`:** sin cambios previstos.
- **Documentación al aprobar:** actualizar `data-model.md` (la entrada no sobrevive a su juego; el juego sí sobrevive a su entrada), `architecture.md` §3.8 (el mock también elimina y deshace), el **ADR-002** (el formato guardado gana los juegos de ejemplo eliminados), la fila "Relación Collection ↔ Journal" del PRD si procede, y reflejar la feature en `CLAUDE.md`.
- **Proveedor externo de juegos (futuro):** cambiará el significado de eliminar un juego (probablemente "quitar de mi colección") y será la fuente de los datos del juego; se replanteará en su feature.
- Nuevos estilos (aspecto destructivo, papelera, menú, aviso) con tokens existentes; si hace falta un color nuevo, contraste comprobado en `styles.css` / `styles.test.ts`.
- Textos nuevos en `lib/i18n/es.ts`.

## 9. Fuera de alcance

**Editar los datos de un juego** (título, géneros, plataformas, año) o su carátula: vienen del proveedor externo y se tratarán en su feature; rehacer, historial de cambios y deshacer varios pasos (solo se deshace la última eliminación); papelera de reciclaje o archivado; deshacer otras acciones (guardar, editar, crear); eliminar varias entradas o juegos a la vez (selección múltiple, acciones masivas) y modo "Gestionar"; eliminar un juego desde el libro o desde Inicio o Perfil; eliminar la entrada desde la Colección; **eliminar una entrada desde el modo edición**; eliminar o añadir capturas (imágenes); eliminar la cuenta o todos los datos (más allá de "Restaurar datos de ejemplo"); sincronización de las eliminaciones entre pestañas o dispositivos; eliminación en el servidor (backend), autenticación y borrado lógico con sincronización; proveedor externo de juegos; selector de idioma; sonidos; exportar antes de eliminar; animación de pasar página o de desvanecer al eliminar.

## 10. Preguntas abiertas

Ninguna pendiente. Resueltas en la clarificación (ver Decisiones confirmadas): se mantienen la confirmación previa y "Deshacer"; el aviso dura 10 segundos y desaparece al cambiar de vista; los datos de un juego vienen del proveedor externo, donde "eliminar un juego" será "quitar de mi colección".

### Suposiciones (modificables)

1. **Entrada que se muestra tras eliminar:** la anterior cronológicamente; si era la primera, la siguiente; si no queda ninguna, el libro vacío. Sin animación de pasar página.
2. **Un solo nivel de deshacer:** solo la última eliminación; el aviso desaparece al eliminar otra cosa, al cambiar de vista o al recargar.
3. **Duración del aviso:** 10 segundos (decidido), con pausa mientras tiene el foco o el puntero encima; al reanudarse, vuelve a contar el tiempo completo.
4. **Compatibilidad del formato guardado:** los datos que el usuario ya tiene guardados (formato v1) **se siguen leyendo y no se pierden**; el campo nuevo de juegos eliminados es opcional y, si falta, equivale a "ninguno eliminado". Si el plan decide subir de versión, tendrá que migrar los datos v1 en lugar de ignorarlos (el ADR-002 dice que un formato desconocido se ignora, y eso borraría el diario del usuario).
5. **Cascada y deshacer atómicos en el servicio:** eliminar un juego con entrada, y deshacerlo, son una sola operación (el mock la deja atómica: o se hace todo o nada).
6. **Juego de ejemplo eliminado y "resucitar":** volver a escribir su título crea un juego propio nuevo; el de ejemplo solo vuelve con "Restaurar datos de ejemplo" o con "Deshacer".
7. **Foco tras eliminar un juego:** a la tarjeta siguiente (o la anterior si era la última); si no queda ninguna, a la búsqueda o al `EmptyState`.
8. **Una sola acción destructiva a la vez:** nunca hay a la vez un diálogo de eliminar y una página nueva o una edición en curso.
9. **Idempotencia:** eliminar algo que ya no existe (otra pestaña) devuelve `not_found` en el servicio; la interfaz se actualiza y lo avisa sin bloquear.
10. **Menú:** el botón "⋯" es visible siempre (no solo al pasar el ratón), para que funcione en táctil y con teclado.
