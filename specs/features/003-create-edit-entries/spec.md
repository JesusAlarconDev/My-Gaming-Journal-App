# 003 — Crear y editar entradas del diario · Spec

- **Estado:** Implementada
- **Fase:** 2 — Core Journal Experience

## 1. Objetivo

Permitir que el usuario **escriba su propio diario**: añadir una entrada nueva y editar las existentes **directamente sobre las páginas del libro** de `/journal`. Una entrada nueva se escribe en una página en blanco al final del libro ("Tu próxima aventura"), a la que se llega pasando página con un lápiz; la edición reutiliza la misma estructura de doble página que la lectura.

## 2. Contexto

- La 002 entregó el libro de **solo lectura** y dejó explícitamente fuera añadir y editar entradas (002, secciones 4, 10 y 13). Esta feature recoge las ideas de la sección 13 de la 002.
- El PRD incluye en el MVP "Creación y edición de entradas", "Búsqueda y selección de juegos", "Valoraciones", "Reseñas" y "Estados de videojuegos", y su principio 3 dice: "Registrar un juego debe ser rápido y sencillo".
- Regla de producto confirmada: **una única entrada por videojuego**, editable (`data-model.md`).
- Frontend-first (ADR-001): los componentes usan solo `services/`; los servicios mock devuelven copias y sus métodos son `Promise`. No hay backend ni autenticación; el usuario es el fijo del mock.
- El modelo `JournalEntry` ya contiene todos los campos que se van a escribir (`status`, `rating`, `review`, `likedText`, `dislikedText`, `categoryRatings`, `startedAt`, `completedAt`, `playtimeMinutes`…); no se prevén campos nuevos en `contracts`.
- Hoy el libro va de la entrada **más reciente a la más antigua** (RF-9 de la 002), no muestra fechas ni tiempo jugado, y el catálogo mock tiene un solo juego sin entrada; sin cambios no se podría crear casi nada.

### Decisiones confirmadas

| Tema                          | Decisión                                                                                                                                                                                                 | Motivo                                                                                                |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Dónde se escribe              | Sobre las propias páginas del libro, con la misma estructura que una entrada (primera y segunda página)                                                                                                  | Petición del usuario; es la identidad del producto                                                    |
| Frase de la página nueva      | **"Tu próxima aventura"**                                                                                                                                                                                | Elegida entre 8 opciones propuestas                                                                   |
| Orden del libro               | **Cronológico: de la más antigua a la más reciente**                                                                                                                                                     | Para que la página nueva quede al final, como en un diario real. Sustituye a RF-9 de la 002           |
| Cómo se llega a la página nueva | **Solo** con el lápiz flotante, el lápiz de la portada o el botón de la Colección. "Siguiente" desde la última entrada **no** pasa a ella                                                              | Respuesta del usuario: la entrada se crea al pulsar el lápiz, como al pasar a una página nueva a mano |
| Acceso principal              | **Lápiz flotante** con el libro abierto: pasa las páginas con animación hasta la página nueva                                                                                                            | Petición del usuario                                                                                  |
| Otros accesos                 | **Lápiz sobre la portada cerrada** y botón **"Escribir entrada"** en la Colección                                                                                                                        | Elegidos por el usuario                                                                               |
| Edición                       | **Lápiz pequeño en cada página** que ya tiene entrada; el lápiz flotante solo sirve para añadir                                                                                                          | Dos acciones separadas y claras                                                                       |
| Elegir el juego               | En la propia página nueva, en el hueco del título, con buscador                                                                                                                                          | Un solo paso                                                                                          |
| Juego que ya tiene entrada    | En el buscador se indica y ofrece **"Ir a su entrada"**, que navega hasta ella                                                                                                                           | Respuesta del usuario; evita un callejón sin salida con la regla de una entrada por juego             |
| Origen de los juegos          | Buscador sobre un **catálogo mock ampliado** y, si no está, **título libre** que crea un juego propio                                                                                                    | Hay una entrada por juego; sin ampliar casi no se puede crear                                         |
| Catálogo y Colección          | La Colección se mantiene **como hoy** (todos los juegos del catálogo, con o sin entrada). **No** se crea una sección "Catálogo". Decisión provisional                                                   | El catálogo es la fuente de búsqueda, no una pantalla; con proveedor externo la Colección se replanteará |
| Fechas y tiempo jugado        | Se **pueden escribir** (inicio, fin, tiempo jugado) en la **segunda página, junto al estado**, y se **muestran también al leer**                                                                         | Respuesta del usuario; sin mostrarlos, los datos guardados serían invisibles                          |
| Estado inicial                | **Vacío y obligatorio**: hay que elegir un estado para guardar                                                                                                                                           | Respuesta del usuario; no se registra un estado por inercia                                           |
| Persistencia                  | Las entradas y juegos creados o editados **se guardan en `localStorage`** (dentro del servicio mock)                                                                                                     | Permite usar la app de verdad; se sustituye por HTTP en la fase 3                                     |
| ADR de persistencia           | Se crea el **ADR-002 "Persistencia local en el servicio mock"** al aprobar la spec                                                                                                                       | El ADR-001 describe la fase sin persistencia                                                          |
| Restaurar datos de ejemplo    | Acción en la página de **Perfil**                                                                                                                                                                        | Respuesta del usuario                                                                                 |
| Móvil                         | Se escribe **sobre las propias páginas, de una en una**                                                                                                                                                  | Misma experiencia que en escritorio                                                                   |

## 3. User stories

- Como jugador, quiero pulsar un lápiz y que el libro pase a una página en blanco que me invite a escribir mi próxima aventura, para registrar un juego sin salir del libro.
- Como jugador, quiero elegir el juego buscándolo por nombre, o escribir su título si no aparece, para poder registrar cualquier juego.
- Como jugador, quiero que, si busco un juego que ya tiene entrada, pueda ir directamente a ella.
- Como jugador, quiero rellenar estrellas, reseña, "qué te gustó / qué no", calificaciones por categoría, estado, fechas y tiempo jugado sobre las mismas páginas que luego leeré.
- Como jugador, quiero guardar la entrada y verla ya escrita en el libro, y encontrarla igual al volver otro día.
- Como jugador, quiero editar una entrada ya escrita para cambiar mi opinión o corregirla.
- Como jugador, quiero poder descartar lo que estoy escribiendo, y que no se me pierda por un clic accidental.
- Como jugador, quiero empezar una entrada desde un juego de mi Colección que aún no tiene entrada.
- Como jugador con teclado o lector de pantalla, quiero escribir, valorar y guardar sin ratón.
- Como jugador que quiere volver a empezar, quiero restaurar los datos de ejemplo.

## 4. Requisitos funcionales

**RF-1 Orden cronológico.** El libro presenta las entradas de la **más antigua a la más reciente** (por `loggedAt`); "siguiente" avanza hacia lo más reciente. Esto sustituye a RF-9 de la 002 y cambia el sentido del orden de RF-8. Las demás vistas (Inicio, Perfil) conservan "más reciente primero". El indicador de posición sigue siendo "Entrada N de M" con N creciente cronológicamente. Al abrir el libro se muestra la **primera** entrada, la más antigua, como en la 002 (ver Suposiciones).

**RF-2 Lápiz "Nueva entrada".** Con el libro abierto hay un **botón flotante con forma de lápiz**, nombre accesible "Nueva entrada", siempre visible y cómodo en móvil, que no tapa el contenido de las páginas, la X de cerrar ni la barra inferior de navegación.

- Al pulsarlo, el libro pasa a la **página nueva** con una animación de pasar página (RF-9).
- Con el libro sin entradas el lápiz sigue disponible y permite escribir la primera.
- Si ya se está en la página nueva, el lápiz no hace nada nuevo (queda oculto o deshabilitado con `aria-disabled`; se fija en el plan).

**RF-3 Lápiz sobre la portada cerrada.** La portada cerrada muestra también un lápiz "Nueva entrada". Al pulsarlo, el libro se **abre** y pasa a la página nueva. La pestaña y la portada clicable de "Abrir el diario" (RF-1 de la 002) siguen funcionando igual.

**RF-4 Página nueva.** Es una **doble página en blanco** con la misma estructura que una entrada (RF-3, RF-4 y RF-5 de la 002), siempre **la última** del libro, con el encabezado manuscrito **"Tu próxima aventura"** en el lugar donde luego irá el nombre del juego. Solo existe mientras se está creando y **solo se llega a ella con el lápiz flotante, el lápiz de la portada o el botón de la Colección**: no forma parte del recorrido de lectura y "siguiente" en la última entrada sigue deshabilitado. El indicador de posición muestra "Nueva entrada" en lugar de "Entrada N de M". Solo puede haber una página nueva en curso.

**RF-5 Elegir el juego.** En el hueco del título de la página nueva hay un **campo con buscador** (combobox accesible) sobre los juegos del catálogo.

- Las sugerencias se filtran por título al escribir, sin distinguir mayúsculas ni acentos.
- Los juegos que **ya tienen entrada** aparecen indicados ("Ya está en tu diario") y **no se pueden elegir** (una entrada por juego). Esa sugerencia ofrece **"Ir a su entrada"**: el libro abandona la página nueva (con la confirmación de RF-10 si hay algo escrito) y pasa, con animación de pasar página, a la entrada de ese juego.
- Si no hay coincidencia exacta, se ofrece **"Añadir «{título}» como juego nuevo"**, que crea un juego propio (sin carátula, con placeholder). Si el título coincide (sin distinguir mayúsculas ni acentos) con un juego existente, se ofrece ese y no se crea un duplicado.
- Al elegir un juego, su título pasa a ser el encabezado de la página y aparece su carátula. Antes de guardar se puede cambiar de juego.
- Si se llega desde la Colección (RF-11), el juego ya viene elegido.

**RF-6 Campos editables.** La página nueva y el modo edición (RF-8) permiten rellenar:

- **Primera página:** valoración de 1 a 5 estrellas (opcional; se puede quitar) y el texto de la reseña (`review`, opcional).
- **Segunda página:** "¿Qué te gustó?" y "¿Qué no te gustó?" (texto libre, opcionales); las cuatro calificaciones por categoría (gameplay, historia, música, gráficos; cada una opcional, de 1 a 5, se puede quitar); el **estado** del juego (los 5 estados, obligatorio y **sin valor inicial**); y, junto al estado, un bloque con la **fecha de inicio**, la **fecha de fin** y el **tiempo jugado** (los tres opcionales).
  - Las fechas usan el selector de fecha nativo; solo se guarda el día.
  - El tiempo jugado se escribe en **horas y minutos** (minutos de 0 a 59) y se guarda como minutos totales (`playtimeMinutes`).
- Las **capturas** no son editables (la subida de imágenes está fuera de alcance): se muestran los marcos vacíos de siempre.
- Los **juegos sugeridos** no son editables: una entrada nueva no tiene sugerencias y se muestra como una entrada sin ellas (casos límite de la 002).
- Todos los campos son controles reales (campos de texto, grupo de opciones para las estrellas, selector de estado, campos de fecha y de número) con aspecto de papel, y se leen en un orden lógico.

**RF-7 Guardar y descartar.** La página nueva y el modo edición tienen **"Guardar entrada"** y **"Descartar"**.

- **Guardar** valida: el juego es obligatorio y el estado es obligatorio; la fecha de fin no puede ser anterior a la de inicio; las fechas no pueden ser futuras; el tiempo jugado no puede ser negativo. Los demás campos son opcionales. Los errores se muestran junto al campo, con texto, y el foco va al primer campo con error.
- Al guardar una entrada nueva se crea con `userId` del usuario actual, `loggedAt` = momento del guardado y `images` vacío; el libro muestra la entrada guardada en modo lectura (queda la última por orden cronológico) y lo anuncia ("Entrada guardada: {juego}").
- **Descartar** cancela sin guardar: con cambios pide confirmación; sin cambios sale directamente. Tras descartar una entrada nueva el libro vuelve a la última entrada previa (o al estado de libro vacío); en una edición vuelve a la lectura de esa entrada.
- Guardar dos veces seguidas (doble clic) no crea dos entradas.

**RF-8 Editar una entrada.** Cada página con entrada muestra un **lápiz pequeño** "Editar esta entrada", distinto del flotante y situado de modo que no tape la X de cerrar.

- Al pulsarlo, la doble página pasa a **modo edición** sobre la misma estructura, con los campos de RF-6. El **juego no se puede cambiar** (se muestra su título como encabezado normal).
- Guardar actualiza la entrada conservando `id`, `userId`, `gameId` y `loggedAt` (la edición no cambia la fecha de registro ni el orden del libro).
- Solo se edita una entrada a la vez; no se puede editar mientras hay una página nueva en curso, ni al revés.
- En modo edición no se puede pasar a otra entrada sin guardar o descartar (RF-10).

**RF-9 Animaciones.** Ir a la página nueva, o a la entrada de un juego desde el buscador (RF-5), usa la animación de **pasar página** de la 002, **una sola vez** aunque haya muchas entradas intermedias (no pasa las páginas una a una). Se reutiliza la técnica de capas decorativas de la 002 (`aria-hidden`, `inert`, solo `transform`/`opacity`, retiradas por `animationend` y temporizador de seguridad). Mientras animan se ignoran las pulsaciones. Con movimiento reducido el cambio es instantáneo.

**RF-10 Cambios sin guardar.** Si hay cambios en una página nueva o en una edición y el usuario intenta **salir** (anterior/siguiente, cerrar el libro, cambiar de vista de la app, pulsar de nuevo un lápiz, "Ir a su entrada", restaurar datos), aparece una **confirmación accesible** ("Descartar los cambios" / "Seguir escribiendo"). Al recargar la página los cambios no guardados se pierden (no hay borradores).

**RF-11 Acceso desde la Colección.** Cada Polaroid de un juego **sin entrada** muestra un botón **"Escribir entrada"**. Al pulsarlo se navega a `/journal` y el libro **se abre en la página nueva con ese juego ya elegido**. Los juegos que ya tienen entrada no muestran este botón.

**RF-12 Servicios y persistencia.** Los servicios exponen operaciones para **crear una entrada**, **actualizar una entrada** y **crear un juego propio**, siempre como `Promise` y devolviendo copias.

- El servicio mock **guarda en `localStorage`** las entradas y los juegos creados o modificados y los recupera al cargar; el resultado sigue siendo "datos de ejemplo + cambios del usuario".
- El servicio **rechaza** crear una segunda entrada para el mismo (`userId`, `gameId`) con un error identificable, no solo con una comprobación en la interfaz.
- Si `localStorage` no está disponible, está lleno o contiene datos ilegibles, la app **sigue funcionando** con los datos de ejemplo en memoria y avisa de forma no bloqueante de que los cambios no se conservarán.
- Los componentes nunca tocan `localStorage` ni los datos mock.

**RF-13 Restaurar datos de ejemplo.** En la página de **Perfil** existe la acción **"Restaurar datos de ejemplo"** que, tras confirmación, borra las entradas y los juegos creados o editados y devuelve los datos iniciales.

**RF-14 Catálogo mock ampliado.** Se amplía el catálogo con **unos 12 juegos más** (título, plataformas, géneros, año; con carátula de ejemplo local y sin hotlinking, como las existentes). Los juegos de entradas existentes y las capturas de ejemplo no cambian. El juego sin carátula (Skyrim) se mantiene para ejercitar el placeholder. No se crea ninguna sección "Catálogo": el catálogo solo alimenta el buscador y, como hasta ahora, la Colección.

**RF-15 Reflejo en el resto de la app.** Tras guardar, **Inicio, Colección y Perfil** reflejan los cambios (últimas entradas, estadísticas, estado y valoración de cada juego, juegos propios en la Colección) sin recargar la página.

**RF-16 Fechas y tiempo jugado al leer.** La segunda página, en modo lectura, muestra junto al estado un bloque con "Empecé el …", "Terminé el …" y "Tiempo jugado: N h M min" (cambia RF-5 de la 002). Lo que no tenga valor se omite sin dejar huecos; si no hay ninguno, el bloque no aparece. Las fechas se muestran en formato local (español) y **sin desfase por zona horaria**: el día guardado es el día mostrado.

## 5. Requisitos no funcionales

- **Arquitectura:** componentes y pantallas en `features/journal/`; la validación, el orden, el filtrado del buscador, la conversión horas/minutos y la lógica de la página nueva en `lib/` o en hooks; `localStorage` solo dentro de `services/mock`; la interfaz de servicios no menciona el almacenamiento (sustituible por HTTP sin tocar vistas).
- **Accesibilidad:**
  - Todos los campos tienen etiqueta visible o accesible; los errores se asocian al campo y se anuncian; el color no es el único indicador.
  - Las estrellas editables son un **grupo de opciones** operable con teclado (flechas) con foco visible y que anuncia el valor ("3 de 5 estrellas"); las categorías igual.
  - El buscador de juegos cumple el patrón de combobox (teclado, sugerencia activa anunciada, Esc).
  - Los diálogos de confirmación atrapan el foco, se cierran con Esc y devuelven el foco al origen.
  - Foco predecible: al llegar a la página nueva va al campo del juego; al entrar en edición, al primer campo; al guardar, al encabezado de la entrada guardada. Los cambios se anuncian con `aria-live="polite"`.
  - Lápices y botones: nombre accesible, contraste ≥ 3:1, objetivo táctil suficiente, foco visible.
  - Contraste de texto ≥ 4.5:1 en los campos sobre papel; el texto escrito por el usuario es legible y no manuscrito decorativo ilegible.
  - Con `prefers-reduced-motion` no hay animaciones de movimiento.
- **Responsive:** utilizable de 360 px a escritorio ancho, sin scroll horizontal; en libro de una sola página (< 720 px) se escribe página a página, conservando lo escrito al cambiar de página o al cruzar el umbral.
- **Rendimiento:** animaciones solo con `transform`/`opacity`; sin librerías de animación.
- **Dependencias:** sin librerías nuevas (combobox y diálogo hechos con HTML y la plataforma); cualquier excepción se justifica en el plan.
- **Textos:** todos en `lib/i18n/es.ts`, incluida la frase "Tu próxima aventura".
- **Estética:** Cozy Scrapbook; la estética no compromete la usabilidad.

## 6. Criterios de aceptación

1. El libro muestra las entradas de la más antigua a la más reciente, el indicador es correcto, "siguiente" avanza hacia lo más reciente y el libro se abre en la primera entrada. Inicio y Perfil siguen mostrando lo más reciente primero.
2. En la última entrada, "siguiente" sigue deshabilitado: no existe otro camino a la página nueva que los lápices y la Colección.
3. Con el libro abierto hay un lápiz "Nueva entrada" visible que no tapa contenido, la X ni la barra inferior en 360 px.
4. Al pulsar el lápiz el libro pasa, con una única animación de pasar página, a la página nueva con el encabezado "Tu próxima aventura"; con movimiento reducido el cambio es instantáneo.
5. En la portada cerrada, el lápiz abre el libro y llega a la página nueva; la forma actual de abrir el libro sigue funcionando.
6. Con el diario vacío se puede crear la primera entrada.
7. En la página nueva se busca un juego por título (sin distinguir mayúsculas ni acentos); los juegos que ya tienen entrada aparecen indicados, no se pueden elegir y ofrecen "Ir a su entrada", que navega hasta ella con confirmación si hay algo escrito.
8. Si el título no existe, "Añadir «título» como juego nuevo" crea un juego propio sin carátula; un título que coincide con uno existente no crea duplicado.
9. Al elegir un juego, aparece su título como encabezado y su carátula (o placeholder).
10. Se pueden rellenar valoración, reseña, "qué te gustó", "qué no te gustó", las 4 categorías, el estado, las fechas de inicio y fin y el tiempo jugado (horas y minutos), y se pueden quitar la valoración y cada categoría.
11. El estado empieza vacío. Guardar sin juego o sin estado, con fin anterior al inicio, con fechas futuras o con tiempo negativo muestra el error junto al campo y no guarda; el foco va al primer error.
12. Guardar una entrada válida la crea, el libro la muestra en lectura como la última, se anuncia y no se duplica con un doble clic.
13. Descartar con cambios pide confirmación; sin cambios sale directo; el libro vuelve a la entrada anterior.
14. Salir (anterior/siguiente, cerrar, cambiar de vista, otro lápiz, "Ir a su entrada") con cambios sin guardar pide confirmación accesible.
15. Cada página con entrada tiene un lápiz de edición que no tapa la X; en edición el juego no se puede cambiar y se pueden modificar todos los campos de RF-6.
16. Guardar una edición conserva `id`, `gameId` y `loggedAt` y no cambia el orden; el libro y el resto de vistas muestran los valores nuevos sin recargar.
17. La segunda página, en lectura, muestra las fechas y el tiempo jugado cuando existen, omite los que faltan sin huecos y no cambia el día por la zona horaria.
18. Recargar la página conserva las entradas y juegos creados o editados.
19. El servicio rechaza una segunda entrada para el mismo juego.
20. Si `localStorage` no funciona o está corrupto, la app sigue usable con los datos de ejemplo y avisa sin bloquear.
21. "Restaurar datos de ejemplo" está en Perfil y, tras confirmar, elimina lo creado y devuelve los datos iniciales.
22. En la Colección, solo los juegos sin entrada muestran "Escribir entrada", que abre el libro en la página nueva con ese juego elegido. No existe una sección "Catálogo".
23. El catálogo mock incluye los juegos nuevos con carátula, y Skyrim sigue sin carátula.
24. Todo (abrir, buscar, valorar, escribir, guardar, descartar, editar, restaurar) se puede hacer solo con teclado, con foco visible y anuncios; las estrellas son un grupo de opciones.
25. En 360 px se escribe página a página y se conserva lo escrito al cambiar de página y al cruzar el umbral de 720 px.
26. Ningún componente importa datos mock ni toca `localStorage`; los textos están en el diccionario i18n.
27. `typecheck`, `lint`, `test` y `build` pasan, con tests de la lógica (orden, validación, filtrado del buscador, conversión horas/minutos, duplicados), de los servicios (crear, actualizar, rechazo de duplicado, persistencia y fallo de almacenamiento) y de los flujos principales de las vistas.

## 7. Casos límite

- Diario sin entradas; con 1 entrada (anterior y siguiente deshabilitados, lápiz disponible).
- Guardar sin juego, sin estado, o con el título propio vacío o solo con espacios.
- Título propio muy largo; reseña o textos muy largos (el contenido no desborda la página; hay límite de longitud, ver Suposiciones).
- Título que coincide con uno existente salvo mayúsculas o acentos; juego existente que ya tiene entrada ("Ir a su entrada"); título propio repetido en una segunda creación.
- "Ir a su entrada" con la página nueva ya rellena (reseña, estrellas…): pide confirmación antes de abandonarla.
- Pulsar el lápiz estando ya en la página nueva; pulsar el lápiz de edición con otra edición en curso; pulsar un lápiz durante una animación.
- Doble clic o Enter repetido en "Guardar".
- Salir con cambios: anterior/siguiente, X de cerrar, cambio de vista, lápiz, restaurar datos, y recarga (sin aviso de borrador: se pierde).
- Cruzar el umbral de 720 px o redimensionar la ventana con la página nueva o una edición en curso: se conserva lo escrito y la página.
- Quitar una valoración o una categoría ya puesta; editar dejando una reseña vacía (se muestra "sin reseña").
- Fechas: solo fecha de fin sin inicio (se permite); fin anterior al inicio; fecha futura; fecha borrada al editar; entrada antigua con fechas guardadas en UTC (el día mostrado no cambia en husos horarios negativos).
- Tiempo jugado: 0 h 0 min; solo horas; solo minutos; minutos fuera de 0–59; valores no numéricos o negativos; tiempo de una entrada existente que no es múltiplo de hora (p. ej. 420 min = 7 h 0 min; 4380 min = 73 h 0 min).
- Guardar una edición sin cambios.
- `localStorage` no disponible, lleno, con JSON corrupto o de una versión anterior; dos pestañas abiertas a la vez (gana la última escritura; no se sincronizan).
- Entrada de un juego propio: sin carátula, sin géneros ni plataformas (la Colección y las tarjetas lo muestran sin errores).
- Restaurar los datos de ejemplo con una edición en curso (RF-10).
- Muchas entradas: la animación a la página nueva sigue siendo una sola.
- Falla el servicio al guardar: el contenido escrito no se pierde, se muestra un error no bloqueante y se puede reintentar.

## 8. Dependencias

- Features 001 (shell, servicios, i18n) y 002 (libro, animaciones de página, `useBookLayout`, `usePrefersReducedMotion`) implementadas.
- **Cambios en la 002 al aprobar:** RF-9 (orden), el sentido de RF-8 (anterior/siguiente), y RF-5 (la segunda página gana el bloque de fechas y tiempo jugado, RF-16 de esta spec); y su sección 13, que queda cubierta aquí. Se anotará como "Cambio posterior (003)" en la 002.
- **Cambios en servicios:** `JournalService` y `GameService` (`services/types.ts`) ganan operaciones de escritura; `listEntries` conserva su contrato "más reciente primero" para Inicio y Perfil, y el libro presenta el orden cronológico.
- **`packages/contracts`:** ninguno previsto; si un juego propio necesitara una marca (por ejemplo, origen), se decide en el plan y se reflejaría en `data-model.md` (que ya reserva `externalId`/`source`).
- **Documentación al aprobar:** actualizar `data-model.md` y crear el **ADR-002 "Persistencia local en el servicio mock"** (el ADR-001 describe la fase sin persistencia; el ADR-002 la matiza sin sustituirla).
- **Datos mock:** unos 12 juegos nuevos con carátulas de ejemplo en `apps/web/public/mock/covers/`.
- **Colección ↔ Journal:** la Colección ya muestra todos los juegos del catálogo, con o sin entrada; ampliar el catálogo la llenará de juegos sin entrada. Se mantiene así de forma **provisional** (ver Decisiones); la relación definitiva sigue pendiente en el PRD y se replanteará con el proveedor externo de juegos.
- Nuevos tokens o estilos del libro (lápiz, campos con aspecto de papel, estado de edición) con contraste verificado en `styles.css` / `book.css`.
- Textos nuevos en `lib/i18n/es.ts`.

## 9. Fuera de alcance

Eliminar entradas o juegos; cambiar el juego de una entrada existente; una sección o pantalla "Catálogo"; subir, añadir o quitar capturas e imágenes; borradores que sobrevivan a una recarga; deshacer/rehacer; recomendaciones reales y edición de los juegos sugeridos; proveedor externo de juegos y búsqueda en línea; editar datos de un juego (género, plataformas, año) más allá de crearlo con su título; índice, búsqueda o filtros del diario o de la Colección (la búsqueda, los filtros y el orden de la Colección se hicieron después en la 004; el índice del diario sigue pendiente); personalizar portadas; backend, autenticación y sincronización entre dispositivos o pestañas; selector de idioma; sonidos; exportar o imprimir; gestos de deslizar; pasar a la página nueva con "siguiente" desde la última entrada.

**Cambio posterior (005):** la spec `005-delete-entries-games` cubre "eliminar entradas o juegos" y "deshacer" para esa eliminación (solo la última, durante unos segundos). Siguen fuera de alcance rehacer, editar los datos de un juego y eliminar varias cosas a la vez.

## 10. Preguntas abiertas

Ninguna pendiente. Resueltas en la clarificación (ver Decisiones confirmadas): acceso solo con los lápices y la Colección; fechas y tiempo jugado editables y visibles en la segunda página; estado inicial vacío y obligatorio; "Ir a su entrada" desde el buscador; Colección sin cambios y sin sección "Catálogo" (provisional); "Restaurar datos de ejemplo" en Perfil; ADR-002.

### Suposiciones (modificables)

1. **Apertura del libro:** se abre en la **primera** entrada (la más antigua) y, si se cierra y se reabre, también en la primera, como en la 002 (su suposición 7 no cambia). Para llegar a la última hay que pasar las páginas; a la página nueva solo se llega con los lápices o la Colección. Si no hay entradas, muestra el libro vacío de la 002.
2. **Límites de longitud:** título propio ≤ 120 caracteres; reseña, "qué te gustó" y "qué no te gustó" ≤ 2000 caracteres cada uno, con contador visible al acercarse.
3. **Fecha de registro:** `loggedAt` es el momento del guardado y no cambia al editar.
4. **Una sola animación:** el viaje a la página nueva (o a la entrada de otro juego) es una única animación de pasar página con independencia del número de entradas.
5. **Juego propio:** `id` generado en el cliente, `platforms` y `genres` vacíos y sin carátula; no se puede editar después.
6. **Sin borradores:** lo no guardado no se conserva al recargar ni se guarda automáticamente.
7. **Dos pestañas:** `localStorage` no se sincroniza entre pestañas; gana la última escritura.
8. **Una acción por vez:** nunca hay a la vez una página nueva y una edición en curso.
9. **Fechas:** se guardan como día (medianoche UTC, como los datos de ejemplo) y se muestran sin convertir a la zona horaria local; no se admiten fechas futuras; la fecha de fin puede escribirse sin la de inicio, pero no ser anterior si ambas existen.
10. **Tiempo jugado:** se escribe en horas (entero ≥ 0) y minutos (0–59) y se guarda como minutos totales; sin tiempo escrito no se guarda `playtimeMinutes`.
