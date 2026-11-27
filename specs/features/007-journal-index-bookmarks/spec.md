# 007 — Índice del diario y marcapáginas · Spec

- **Estado:** Aprobada
- **Fase:** 2 — Core Journal Experience

## 1. Objetivo

Añadir al libro del diario un **índice** justo después de la portada, con los juegos que tienen entrada en el orden del libro, desde el que se puede ir a cualquier entrada o empezar una nueva. Desde cada fila del índice se pone un **marcapáginas**: una cinta con el título del juego que sobresale del borde del libro, con estilo y color elegidos por el usuario, y que lleva directamente a esa entrada. Dentro de la entrada marcada se ve el resto de la cinta, como una pegatina o etiqueta sobre la página.

## 2. Contexto

- El libro (`features/journal/JournalBook.tsx`, 002) empieza cerrado y hoy se abre en la **primera** entrada (la más antigua). Las entradas siguen el orden de `chronological` (`lib/library.ts`, de más antigua a más reciente). Para llegar a una entrada concreta hay que pasar páginas o venir desde la Colección o la ficha (`journalTarget`, 004 y 006).
- La navegación del libro es lógica pura en `lib/book.ts` (`BookPosition { entryIndex, side }`, `START_POSITION`, `canGoNext/Previous`, `positionAfterRemoval`…). La "página nueva" (003) ya es una posición **virtual** (índice `total`). El índice será otra página virtual, esta vez **antes** de la primera entrada, y puede ocupar varias páginas.
- Crear una entrada ya existe: el lápiz flotante (`NewEntryPencil`) abre la página nueva, cuyo buscador (`GameSearchCombobox`) permite elegir un juego o **crear uno nuevo** por su título (003). Toda salida del modo edición pasa por `guard` (`useBookEditing`).
- Eliminar una entrada o un juego se puede deshacer (005); el juego vuelve con el mismo `id`.
- **Los marcapáginas son datos nuevos que hay que guardar.** Hoy el mock guarda en `localStorage` las entradas, los juegos propios y los juegos de ejemplo eliminados (`game-journal:v1`, ADR-002). Esta feature necesita un tipo nuevo en `packages/contracts`, un servicio nuevo y un campo opcional en la instantánea (RF-12).
- Frontend-first (ADR-001): las vistas usan solo `services/`.

### Decisiones confirmadas

| Tema                          | Decisión                                                                                                                                   | Motivo                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Dónde está el índice          | Después de la portada y antes de la primera entrada; **al abrir el libro se llega al índice**                                              | Petición del usuario                                                      |
| Orden del índice              | El **orden del libro** (cronológico, de la entrada más antigua a la más reciente)                                                          | Respuesta del usuario; el índice coincide con el orden de las páginas    |
| Qué juegos aparecen           | **Solo los que tienen entrada** en el libro                                                                                                | Respuesta del usuario; cada fila y cada marcapáginas llevan a una página |
| Nueva entrada desde el índice | **No**: las entradas nuevas solo se empiezan con el lápiz flotante (decidido en la revisión visual)                                         | Respuesta del usuario                                                     |
| Clic en el icono de la fila   | Pone el marcapáginas y abre un **tooltip** (estilo, color y "Quitar"); si ya estaba puesto, solo abre el tooltip                           | Respuesta del usuario                                                     |
| Clic en la cinta del borde    | **Lleva a la entrada**, sin pasos intermedios                                                                                              | Respuesta del usuario                                                     |
| Máximo                        | **8** marcapáginas (el usuario querría 10; se empieza con 8 para probar, así que el máximo es una constante fácil de cambiar)               | Respuesta del usuario                                                     |
| Estilos y colores             | **3 estilos** (cinta de tela, pestaña de papel, washi tape) y **6 colores** de la paleta                                                   | Propuesta aceptada                                                        |
| Color inicial                 | **Va rotando**: el siguiente color de la paleta que no esté en uso, con estilo cinta                                                       | Respuesta del usuario                                                     |
| Orden de los marcapáginas     | En el **orden del índice**, no en el orden en que se pusieron                                                                              | Petición del usuario                                                      |
| Libro cerrado                 | Los marcapáginas **se ven en la portada cerrada**, y pulsarlos abre el libro directamente en esa entrada                                    | Respuesta del usuario                                                     |
| Quitar                        | **Inmediato**, sin confirmación ni "Deshacer"                                                                                              | Respuesta del usuario                                                     |
| Móvil                         | Las cintas salen por el **borde superior**, con **6 pestañas como mucho** contando "Índice" (los 5 primeros marcapáginas del libro)          | Respuesta del usuario (revisión visual)                                   |
| Al editar                     | La cinta de dentro de la entrada **también se ve en modo edición**                                                                         | Respuesta del usuario                                                     |
| Eliminar y deshacer           | Eliminar la entrada (o el juego) quita su marcapáginas; **deshacer no lo devuelve**                                                        | Respuesta del usuario                                                     |
| Volver al índice              | Una **pestaña fija "Índice"** en el borde, encima de los marcapáginas, con aspecto distinto; no cuenta para el máximo                      | Respuesta del usuario                                                     |

## 3. User stories

- Como jugador, quiero abrir el diario y encontrarme un índice con mis juegos para ir directo al que me interesa.
- Como jugador, quiero empezar una entrada nueva desde el índice.
- Como jugador, quiero marcar mis juegos favoritos con un marcapáginas que sobresalga del libro, para volver a ellos con un clic, incluso con el libro cerrado.
- Como jugador, quiero elegir el estilo y el color de cada marcapáginas para que el diario se sienta mío.
- Como jugador, quiero que al abrir una entrada marcada se vea la cinta dentro de la página, como en un cuaderno de verdad.
- Como jugador, quiero volver al índice desde cualquier página sin pasarlas todas.
- Como jugador, quiero que mis marcapáginas sigan ahí al volver otro día.

## 4. Requisitos funcionales

**RF-1 Índice en el libro.** El índice es la primera posición del libro abierto, antes de la primera entrada. **Al abrir la portada se llega al índice** (antes se llegaba a la primera entrada). "Anterior" desde la primera entrada lleva a la última página del índice, y "siguiente" desde la última página del índice lleva a la primera entrada. Lleva el título visible "Índice". Cerrar el libro desde el índice funciona como desde cualquier entrada.

**RF-2 Contenido del índice.** El índice lista **solo los juegos que tienen entrada**, en el **orden del libro** (cronológico, como `chronological`). Cada fila muestra el **nombre del juego** y, al final a la derecha, el **botón de marcapáginas** (icono). El índice muestra también cuántos marcapáginas hay puestos sobre el máximo (p. ej. "Marcapáginas: 3 de 8").

**RF-3 Ir desde el índice.** Pulsar el nombre de un juego lleva el libro a la primera página de esa entrada, sin pasar por las intermedias. *Decidido por defecto:* el salto no anima página a página; como mucho hace un único paso de página, y ninguno con movimiento reducido.

**RF-4 Índice de varias páginas.** Si las filas no caben en una página, el índice continúa en las siguientes (en doble página, izquierda y derecha; con una sola página, una detrás de otra) y se recorre con las flechas del libro. Cuántas filas caben por página lo fija el plan.

**RF-5 Nueva entrada.** El índice **no** tiene un botón "Nueva entrada": una entrada nueva se empieza, como hasta ahora, con el lápiz flotante (003), que también está con el índice a la vista. *(Se probó un botón en el índice y se quitó en la revisión visual.)*

**RF-6 Poner un marcapáginas.** Pulsar el icono de una fila sin marcapáginas lo **pone** con estilo **cinta** y el **siguiente color de la paleta que no esté en uso** (si todos están en uso, el primero de la paleta), y abre su tooltip de personalización (RF-8). El icono indica su estado (`aria-pressed`) y tiene nombre accesible ("Marcapáginas de {juego}").

**RF-7 Límite de 8.** Como máximo hay **8** marcapáginas a la vez; el máximo es una constante única, fácil de cambiar (p. ej. a 10). Con 8 puestos, los iconos de las filas sin marcapáginas no permiten añadir otro y explican por qué ("Puedes tener hasta 8 marcapáginas; quita uno para añadir otro"). Los que ya están puestos siguen abriendo su tooltip. El servicio también hace cumplir el límite, con un error identificable, no solo la interfaz.

**RF-8 Tooltip de personalización.** Pulsar el icono de una fila **con** marcapáginas abre su tooltip (también se abre al ponerlo, RF-6). El tooltip permite:
- elegir el **estilo** entre 3: cinta de tela, pestaña de papel o washi tape;
- elegir el **color** entre 6 colores de la paleta, con nombre accesible para cada uno (el color no es el único indicador);
- **"Quitar"** el marcapáginas, de forma **inmediata**, sin confirmación ni "Deshacer" (RF-9).

Los cambios se aplican al momento y se ven a la vez en la cinta del borde y en la de la entrada. El tooltip se cierra con Escape, al pulsar fuera o al volver a pulsar el icono, y el foco vuelve al icono. *Decidido por defecto:* es un diálogo no modal anclado al icono, operable por teclado.

**RF-9 Quitar.** "Quitar" borra el marcapáginas al momento, cierra el tooltip y deja el foco en el icono de la fila. Al volver a ponerlo, empieza otra vez con estilo cinta y el siguiente color libre.

**RF-10 Marcapáginas en el borde del libro.** Con el libro abierto, cada marcapáginas sobresale por el **borde derecho**, apilados de arriba abajo en el **orden del índice** (el 3.º juego va por encima del 5.º, sea cual sea el orden en que se pusieron). Cada uno muestra el **título del juego en pequeño**, truncado si es largo; el título completo está en su nombre accesible ("Ir a {juego}"). Pulsarlo lleva a esa entrada como RF-3. El de la entrada que se está viendo se distingue visualmente y con `aria-current`. Encima de todos está la **pestaña fija "Índice"** (RF-11).

**RF-11 Pestaña "Índice".** Con el libro abierto hay siempre una pestaña en el borde, por encima de los marcapáginas y con un aspecto distinto, que lleva a la primera página del índice. No cuenta para el máximo y no se puede personalizar ni quitar. En el índice se marca como actual (`aria-current`).

**RF-12 Libro cerrado.** Con el libro cerrado, los marcapáginas **también sobresalen de la portada**, en el mismo orden. Pulsar uno abre el libro **directamente en esa entrada**, igual que al llegar desde la Colección (004): el libro aparece abierto, sin animar la portada y con el foco en el título de la entrada. Con el libro cerrado no hay pestaña "Índice", porque abrir la portada ya lleva al índice.

**RF-13 La cinta dentro de la entrada.** En la entrada de un juego marcado se ve sobre la página **el resto de la cinta**, continuación visual de lo que sobresale, con el mismo estilo y color. Es **decorativa** (`aria-hidden`, sin eventos de puntero), **no tapa** texto ni controles (tampoco el lápiz ni la papelera de la esquina) y se ve **en lectura y en edición**. No aparece en la página nueva ni en el índice. Su sitio exacto en cada maquetación lo fija el plan.

**RF-14 Móvil.** Por debajo de `md`, las cintas y la pestaña "Índice" salen por el **borde superior** del libro, de izquierda a derecha en el orden del índice, con el principio del título. Caben **6 pestañas como mucho**, contando "Índice": con el libro abierto, "Índice" y los **5 primeros** marcapáginas del libro; en la portada cerrada (sin "Índice"), los 6 primeros. Los demás siguen siendo marcapáginas (pulsados en el índice, y con su cinta en escritorio), pero en el teléfono no tienen cinta ni se ve su cola en la página. El máximo de marcapáginas sigue siendo 8 en cualquier pantalla (RF-7).

**RF-15 Persistencia.** Los marcapáginas se leen y se escriben solo a través de un servicio (nuevo `BookmarkService` en `services/types.ts`), con `Promise` y copias como el resto. En el mock se guardan en la instantánea de `localStorage` en un campo **opcional** nuevo, **sin subir la versión** (como `removedGameIds`, ADR-002). Si el campo existe pero no es válido, la instantánea se trata como ilegible. "Restaurar datos de ejemplo" borra los marcapáginas. Sin almacenamiento disponible, viven en memoria.

**RF-16 Eliminar y deshacer.** Eliminar una entrada, o un juego con entrada, **quita su marcapáginas**, dentro de la misma operación del servicio. **Deshacer no lo devuelve**: la entrada vuelve sin marcapáginas. *Decidido por defecto:* tras eliminar la primera entrada, el libro muestra la página anterior, que ahora es el índice.

**RF-17 Edición y cambios sin guardar.** Pulsar un marcapáginas, la pestaña "Índice" o un juego del índice mientras se escribe o edita pasa por `guard` (confirmación de salida, 003). Mientras el libro anima, se ignoran estas pulsaciones, como en el resto del libro.

**RF-18 Llegar con destino.** Entrar en el diario con destino (`openEntryFor` / `startNewEntryFor`, desde la Colección o la ficha) sigue llevando a la entrada o a la página nueva, no al índice.

## 5. Requisitos no funcionales

- **Arquitectura:** el orden del índice y de los marcapáginas, el reparto en páginas, el siguiente color libre, el límite y la nueva posición del índice en el libro son lógica pura en `lib/` (`lib/book.ts` y un módulo nuevo), con tests. Los componentes no tocan `localStorage` ni datos mock.
- **Modelo de datos:** un tipo nuevo `Bookmark` en `packages/contracts`, con **un marcapáginas como mucho por entrada**, su estilo (`BookmarkStyle`: tres valores) y su color (`BookmarkColor`: seis valores). La forma exacta la fija el plan. Al aprobar se actualizan `data-model.md` y ADR-002 (sección de actualización); no hace falta un ADR nuevo.
- **Servicio:** el servicio hace cumplir el límite, que no haya dos marcapáginas para la misma entrada y que la entrada exista, con errores identificables (`ServiceError`), como `duplicate_entry`.
- **Accesibilidad:** el índice es una lista semántica con nombre; los marcapáginas y la pestaña "Índice", un grupo de navegación con nombre ("Marcapáginas"); el color nunca es el único indicador (el título, `aria-current` y `aria-pressed` van en texto o atributos); los 6 colores y la pestaña "Índice" pasan AA con su texto (se añaden a `styles.test.ts`); foco visible; orden de tabulación lógico (los marcapáginas no se intercalan entre los controles de la página).
- **Movimiento:** las animaciones nuevas (aparecer un marcapáginas, saltar a la entrada) son decorativas, condicionadas con `motion-safe:` o retiradas con movimiento reducido, siguiendo las reglas del libro (`aria-hidden`, `inert`, solo `transform`/`opacity`).
- **Responsive:** de 360 px a escritorio, sin scroll horizontal; lo que sobresale no puede ensanchar la página.
- **Estética:** Cozy Scrapbook; los marcapáginas como objetos de papelería, con los tokens existentes o nuevos tokens documentados.
- **Textos:** todos en `lib/i18n/es.ts`.
- **Rendimiento:** sin dependencias nuevas (tampoco para el tooltip).

## 6. Criterios de aceptación

1. Al abrir la portada se llega al índice; "siguiente" desde el índice lleva a la primera entrada y "anterior" desde la primera entrada vuelve al índice.
2. El índice lista solo los juegos con entrada, en el orden del libro, cada uno con su nombre y el icono de marcapáginas a la derecha.
3. Con más filas de las que caben en una página, el índice continúa en las siguientes sin desbordar.
4. Pulsar el nombre de un juego del índice lleva a la primera página de su entrada.
5. El índice no tiene botón "Nueva entrada"; el lápiz flotante sigue abriendo la página nueva con el índice a la vista.
6. Pulsar el icono de una fila sin marcapáginas lo pone (cinta, siguiente color libre), lo muestra en el borde con el título del juego y abre el tooltip.
7. En el tooltip se cambian estilo (3) y color (6), y el cambio se ve en la cinta del borde y en la de la entrada; Escape o pulsar fuera lo cierran y el foco vuelve al icono.
8. "Quitar" en el tooltip quita el marcapáginas al momento, sin confirmación.
9. Los marcapáginas se apilan en el orden del índice aunque se hayan puesto en otro orden.
10. Con 8 marcapáginas no se puede añadir un noveno, ni desde la interfaz ni desde el servicio, y se explica por qué; el índice muestra "8 de 8".
11. Pulsar un marcapáginas lleva a su entrada; el de la entrada actual se marca con `aria-current`.
12. La pestaña "Índice" lleva al índice desde cualquier entrada y no cuenta para el máximo.
13. Con el libro cerrado, los marcapáginas se ven en la portada y pulsar uno abre el libro directamente en esa entrada, con el foco en su título.
14. En la entrada de un juego marcado se ve el resto de la cinta, en lectura y en edición, sin tapar texto ni controles; es `aria-hidden`. No aparece en la página nueva ni en el índice.
15. Tras recargar, los marcapáginas siguen ahí con su estilo y color; "Restaurar datos de ejemplo" los borra.
16. Eliminar una entrada (o su juego) marcada quita su marcapáginas, y deshacer devuelve la entrada sin marcapáginas.
17. Con cambios sin guardar, pulsar un marcapáginas, la pestaña "Índice" o un juego del índice pide confirmación.
18. Llegar al diario desde la Colección o la ficha sigue abriendo la entrada o la página nueva, no el índice.
19. Todo se usa con teclado; los controles nuevos tienen nombre accesible; los colores nuevos pasan AA (`styles.test.ts`).
20. `build`, `lint`, `typecheck`, `test` y `prettier --check` pasan; la lógica nueva de `lib/` y el servicio tienen tests.
21. Comprobación visual (usuario): índice, tooltip y marcapáginas cómodos en ≥ 1280 px y en 360 px (cintas arriba). La maquetación móvil y "Nueva entrada" en el índice se revisan e iteran con el usuario.

## 7. Casos límite

- **Sin entradas** → el índice muestra un estado vacío y no hay marcapáginas; la primera entrada se escribe con el lápiz.
- **Muchas entradas** → el índice ocupa varias páginas (RF-4).
- **Título muy largo** → se ajusta en la fila del índice y se trunca en la cinta (completo en su nombre accesible).
- **8 marcapáginas** → RF-7.
- **Los 6 colores en uso** (con 7 u 8 marcapáginas) → el nuevo toma el primero de la paleta; se repiten colores, y por eso el título va siempre en la cinta.
- **Altura del libro** → los 8 marcapáginas y la pestaña "Índice" tienen que caber en el borde en escritorio; en móvil, 6 pestañas en el borde superior (RF-14).
- **Más de 5 marcapáginas en el teléfono** → el 6.º en adelante no tiene cinta con el libro abierto, aunque sea la entrada que se ve; se llega a él desde el índice (RF-14).
- **Saltar a la entrada que ya se está viendo** → no hace nada (ni anima).
- **Pulsar la pestaña "Índice" estando en el índice** → no hace nada.
- **Marcapáginas de una entrada que ya no existe** (borrada en otra pestaña, datos antiguos) → se ignora al cargar y no cuenta para el máximo.
- **Datos guardados ilegibles** en el campo nuevo → la instantánea se trata como ilegible, como en la 005.
- **Eliminar y deshacer** → el marcapáginas no vuelve (RF-16), así que el límite no puede superarse al deshacer.
- **Editar una entrada marcada** → la cinta sigue visible (RF-13); salir por un marcapáginas pasa por `guard`.
- **Libro animando** → se ignoran las pulsaciones en el índice, los marcapáginas y la pestaña.
- **Tooltip abierto y el libro cambia de página o se cierra** → el tooltip se cierra.

## 8. Dependencias

- Features 002 (libro), 003 (página nueva, `guard`, buscador que crea juegos), 004 (`journalTarget`, abrir el libro en una entrada), 005 (eliminar y deshacer) y 006 implementadas.
- **Cambios a decisiones previas** que, al aprobarse, se reflejan en la documentación:
  - 002: el libro tiene un índice antes de la primera entrada y **al abrir la portada se llega al índice**, no a la primera entrada.
  - 005: eliminar una entrada o un juego también quita su marcapáginas, que no vuelve al deshacer.
  - Modelo de datos: tipo `Bookmark` nuevo, servicio `BookmarkService` y campo opcional en la instantánea del mock → `data-model.md`, `architecture.md` §3.8 y ADR-002 (actualización) al aprobar; `CLAUDE.md` y `prd.md` (5.1) al verificar.

## 9. Fuera de alcance

- Juegos sin entrada en el índice (decidido: solo los que tienen entrada).
- Marcapáginas en páginas concretas (la segunda página de una entrada, el índice); se marca la **entrada**.
- Notas o texto propio en el marcapáginas (solo muestra el título del juego).
- Selector de color libre (rueda o hexadecimal); solo la paleta de 6.
- Reordenar los marcapáginas a mano (siguen siempre el orden del índice).
- Confirmación o "Deshacer" al quitar un marcapáginas.
- Recuperar el marcapáginas al deshacer la eliminación de su entrada.
- Buscar o filtrar dentro del índice (para eso está la Colección).
- Marcapáginas o índice fuera del libro (Colección, ficha, Dashboard).

## 10. Preguntas abiertas

Ninguna.

### Decisiones de la clarificación

| Pregunta                       | Decisión                                                                       | Motivo                                                       |
| ------------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Orden del índice               | Orden del libro (cronológico)                                                  | Respuesta del usuario                                        |
| Qué juegos aparecen            | Solo los que tienen entrada                                                    | Respuesta del usuario                                        |
| Máximo                         | 8 (constante; quizá 10 más adelante)                                           | Respuesta del usuario: "empecemos con 8 para probar"         |
| Estilos y colores              | 3 estilos y 6 colores                                                          | Propuesta aceptada                                           |
| Dónde se personaliza           | Tooltip que abre el icono de la fila del índice                                | Respuesta del usuario                                        |
| Qué hace cada clic             | Icono de la fila → pone y abre el tooltip; cinta del borde → va a la entrada   | Respuesta del usuario; navegar sigue costando un solo clic   |
| Color inicial                  | Rota al siguiente color libre                                                  | Respuesta del usuario                                        |
| Dónde se abre el libro         | En el índice                                                                   | Respuesta del usuario                                        |
| Libro cerrado                  | Los marcapáginas se ven y abren el libro en su entrada                         | Respuesta del usuario                                        |
| Quitar                         | Inmediato                                                                      | Respuesta del usuario                                        |
| Móvil                          | Cintas por el borde superior, con el principio del título                      | Respuesta del usuario: "con el inicio de las letras se entiende" |
| Cuántas cintas en el teléfono  | 6 pestañas contando "Índice": los 5 primeros del libro, siempre los mismos     | Respuesta del usuario; en escritorio, las 8                  |
| Cinta al editar                | Se ve también en edición                                                       | Respuesta del usuario                                        |
| Eliminar y deshacer            | El marcapáginas no vuelve                                                      | Respuesta del usuario                                        |
| Volver al índice               | Pestaña fija "Índice" en el borde, fuera del máximo                            | Respuesta del usuario                                        |
| "Nueva entrada" en el índice   | Se quitó tras la revisión visual: solo el lápiz flotante                       | Respuesta del usuario                                        |
| Títulos largos en las cintas   | Como mucho 12 caracteres y "…"; el título entero en el nombre accesible        | Revisión visual: el de Zelda se salía de la cinta            |
| Cintas y borde del libro       | Las cintas quedan bajo el borde del libro y la de la página actual, encima     | Revisión visual: el borde se veía sobre la cinta             |
