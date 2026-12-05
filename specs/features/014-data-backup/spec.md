# 014 — Respaldo de los datos · Spec

- **Estado:** Aprobada
- **Fase:** 3 — Backend Integration (ampliación tras el MVP)

## 1. Objetivo

Que el jugador pueda descargar un respaldo de sus datos en un archivo y, más adelante, volver a subirlo para recuperar lo que le falte, en su cuenta o en otra.

## 2. Contexto

Desde la 009 los datos viven en MongoDB, detrás de una cuenta (011). Si el jugador pierde el acceso, cambia de cuenta o borra algo por error pasados los 7 días en que se puede deshacer (005), no tiene forma de recuperarlo. Un diario personal no debería depender solo de la app: el respaldo le da una copia que es suya.

La función no está en el PRD. Al aprobar la spec se añade (§5 y §7) como ampliación de la Fase 3, antes de la Fase 4.

### Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Formato | **Un archivo JSON solo con datos.** Las capturas (013) **no** se incluyen, y la pantalla del respaldo lo dice explícitamente |
| Restaurar | **Añadir lo que falta**: no se borra ni se cambia nada de lo que ya hay en la cuenta |
| Otra cuenta | Un respaldo se puede restaurar en **cualquier cuenta**, no solo en la que lo generó |

## 3. User stories

- Como jugador, quiero descargar mis datos en un archivo para tener una copia mía de mi diario.
- Como jugador, quiero saber antes de descargarlo qué incluye y qué no (las capturas).
- Como jugador, quiero subir un respaldo y recuperar los juegos, entradas y marcapáginas que me falten, sin perder nada de lo que tengo ahora.
- Como jugador, quiero llevar mis datos a otra cuenta subiendo el respaldo en ella.
- Como jugador, quiero saber qué se añadió y qué se omitió al restaurar, y por qué falla si el archivo no sirve.

## 4. Requisitos funcionales

### Dónde

**RF-1 Sección "Tus datos".** El Perfil tiene una sección nueva "Tus datos" con dos acciones: **Descargar respaldo** y **Restaurar desde un archivo**. Junto a la descarga se dice qué incluye el respaldo y, de forma destacada, que **las capturas no se guardan** en él.

### Descargar

**RF-2 Contenido.** El respaldo contiene los datos **vivos** de la cuenta:

- **Juegos de la colección:** del catálogo (con su `igdbId`) y propios (con su título), con lo que muestra la Colección: título, portada, plataformas, géneros y año.
- **Entradas:** estado, valoración, valoraciones por categoría, reseña, qué gustó y qué no, fechas de inicio y fin, tiempo jugado y la fecha de registro original (`loggedAt`). Cada entrada dice a qué juego del respaldo pertenece.
- **Marcapáginas:** estilo y color, y a qué entrada del respaldo pertenecen.

**RF-3 Lo que nunca lleva.** Ni capturas ni sus direcciones, ni el email, el nombre visible, el idioma, la contraseña o su hash, las sesiones, los ids internos de la base de datos, ni nada eliminado que aún se pueda deshacer.

**RF-4 Formato.** Un archivo JSON en UTF-8, legible por una persona, con una cabecera que lo identifica como respaldo de Game Journal, el **número de versión del formato** y la fecha en que se hizo. Se descarga con un nombre como `game-journal-respaldo-2026-12-04.json`.

**RF-5 Cuenta vacía.** Con la cuenta vacía también se puede descargar: el respaldo no tiene juegos ni entradas.

### Restaurar

**RF-6 Elegir y confirmar.** "Restaurar desde un archivo" abre el selector de archivos (solo `.json`). Al elegir uno, un diálogo de confirmación (`ConfirmDialog`) pregunta si se restaura ese archivo, recordando que solo se añade lo que falta. Cancelar el selector o el diálogo no cambia nada.

**RF-7 Archivo válido o nada.** El archivo se comprueba **entero** antes de escribir nada: formato, versión, cada campo con las mismas reglas que al escribir una entrada (valores, longitudes, fechas) y que las referencias entre juegos, entradas y marcapáginas sean coherentes. Si algo falla, no se restaura nada y se dice qué pasa ("no es un respaldo de Game Journal", "está dañado", "es de una versión más nueva de la app").

**RF-8 Añadir lo que falta.** Al restaurar:

- **Juegos:** un juego del catálogo que la cuenta ya tiene (mismo `igdbId`) o un juego propio con el mismo título (con las reglas de títulos de siempre) **no se duplica**: se usa el que ya está, sin cambiarlo. Los demás se añaden a la colección con los datos del respaldo, **sin consultar IGDB**; la ficha de un juego del catálogo se completa al abrirla, como cualquier copia antigua (012).
- **Entradas:** si el juego ya tiene entrada en la cuenta, **se conserva la de la cuenta** y la del respaldo se omite. Si no, se añade con todo lo que trae, incluida su fecha de registro original, y sin capturas.
- **Marcapáginas:** solo los de las entradas que se añaden. Si no caben (máximo 8 en la cuenta), los que sobran se omiten.
- **Lo eliminado:** un juego o una entrada que la cuenta tiene eliminado (y aún se podría deshacer) no cuenta como existente: el del respaldo se añade.
- **Idioma y cuenta:** no se tocan.

Nada de lo que ya hay en la cuenta se borra ni se modifica.

**RF-9 Una sola operación.** La restauración se aplica entera o no se aplica: si falla a medias (por ejemplo, se cae la conexión con la base de datos), la cuenta queda como estaba.

**RF-10 Resumen.** Al terminar se dice qué pasó: cuántos juegos, entradas y marcapáginas se añadieron y cuántos se omitieron, y por qué (ya estaban, o no cabían más marcapáginas). El resumen recuerda que las entradas restauradas no tienen capturas.

**RF-11 Repetir.** Restaurar dos veces el mismo archivo no duplica nada: la segunda vez todo se omite.

**RF-12 Otra cuenta.** Restaurar un respaldo en una cuenta distinta de la que lo generó funciona igual. El respaldo no guarda de qué cuenta salió.

**RF-13 Lo demás de la app.** Tras restaurar, la Colección, el diario y el Dashboard muestran lo añadido sin recargar la página a mano.

### Textos

**RF-14 Textos.** Todo texto nuevo de la interfaz está en español y en inglés. El contenido del respaldo (títulos, reseñas) no se traduce.

## 5. Requisitos no funcionales

- **Seguridad:** el archivo se trata como datos no fiables: se valida todo con los esquemas de `contracts`, se limita su tamaño y su número de elementos (Suposición: como mucho 5 MB; se fija en el plan) y restaurar tiene un límite de veces por jugador. Ningún texto del archivo se interpreta como HTML. Las direcciones de portada solo se aceptan si son de IGDB (`https://images.igdb.com/`), como las que guarda la app.
- **Privacidad:** el archivo no va cifrado. La sección lo dice ("guárdalo en un sitio seguro: quien lo tenga puede leer tu diario").
- **Compatibilidad:** el número de versión permite leer en el futuro los respaldos que se hagan ahora.
- **Rendimiento:** descargar y restaurar un diario de 500 juegos tarda unos segundos como mucho.
- **Accesibilidad:** las acciones se usan con teclado y tienen nombre accesible; el selector de archivos tiene etiqueta; el resultado y los errores se anuncian a los lectores de pantalla; el foco no se pierde al cerrar la confirmación.
- **Responsive:** funciona desde 360 px.
- **Estética:** Cozy Scrapbook, como las demás tarjetas del Perfil.
- **Tests:** no usan la red (ni IGDB ni Cloudinary).

## 6. Criterios de aceptación

1. El Perfil muestra la sección "Tus datos" con "Descargar respaldo" y "Restaurar desde un archivo", y dice que las capturas no se incluyen.
2. Descargar genera un archivo JSON con la cabecera, la versión y la fecha, y los juegos, entradas y marcapáginas de la cuenta.
3. El archivo no contiene capturas ni sus direcciones, email, nombre, idioma, contraseña, sesiones, ids internos ni datos eliminados.
4. Con la cuenta vacía se descarga un respaldo vacío válido.
5. Elegir un archivo pide confirmación; cancelar el selector o la confirmación no cambia nada.
6. Restaurar en una cuenta vacía deja la cuenta con los mismos juegos, entradas (con su fecha de registro original) y marcapáginas que el respaldo, sin llamar a IGDB.
7. Restaurar en una cuenta con datos añade solo lo que falta: no duplica juegos (por `igdbId` o título), conserva la entrada que la cuenta ya tenía y no cambia nada existente, ni el idioma.
8. Los marcapáginas que no caben se omiten y el resumen lo dice.
9. Restaurar dos veces el mismo archivo no añade nada la segunda vez.
10. Un respaldo de una cuenta se restaura en otra.
11. Un archivo que no es JSON, que no es un respaldo, que está dañado o con un campo inválido, o de una versión más nueva, se rechaza con su mensaje y no escribe nada.
12. Si la restauración falla a medias, la cuenta queda como estaba.
13. Al terminar se muestra el resumen de añadidos y omitidos; la Colección y el diario muestran lo añadido.
14. Ningún jugador puede restaurar en la cuenta de otro ni descargar los datos de otro.
15. Todo se usa con teclado y el resultado se anuncia a los lectores de pantalla.
16. `build`, `lint`, `typecheck` y `test` pasan.

## 7. Casos límite

- Elegir un archivo y cancelar el selector: no cambia nada.
- Un archivo enorme, vacío, que no es JSON, o un JSON que no es un respaldo: se rechaza en la web antes de enviarlo, si se puede, y la API lo vuelve a comprobar.
- Un respaldo con dos entradas para el mismo juego, o un marcapáginas de una entrada que no está en el archivo: archivo inválido.
- Dos juegos propios en el respaldo con el mismo título (según las reglas de títulos), o dos con el mismo `igdbId`: archivo inválido.
- Un juego propio del respaldo con el mismo título que un juego del catálogo de la cuenta: son juegos distintos (como hoy), se añade.
- Una entrada con fechas futuras o un texto más largo que el máximo: archivo inválido (las mismas reglas que al escribir).
- Un juego del respaldo que la cuenta tiene eliminado: se añade de nuevo; si después se intenta deshacer la eliminación, se rechaza como hoy (`duplicate_game`).
- Un juego del catálogo que ya no existe en IGDB: se restaura con los datos del respaldo; su ficha muestra lo que haya.
- La sesión caduca mientras se restaura: como cualquier otra petición (se renueva una vez; si no, la sesión termina).
- Restaurar en dos pestañas a la vez: no duplica nada (las reglas de unicidad de la API siguen valiendo).
- Una entrada restaurada cuyo original tenía capturas: se añade sin capturas.
- Una entrada del respaldo cuyo juego ya tiene entrada en la cuenta: se omite también su marcapáginas.

## 8. Dependencias

- Features 005, 007, 009, 011, 012 y 013 implementadas.
- Cambia los contratos: un formato de respaldo nuevo en `packages/contracts` (esquema y versión). No cambia ninguna entidad guardada. `data-model.md` se actualiza al aprobar la spec con el formato del respaldo.
- Restaurar necesita una operación nueva de la API: hoy crear una entrada pone la fecha actual como `loggedAt`, y la restauración tiene que conservar la original y escribirlo todo en una transacción.
- El plan debe comprobar que un juego del catálogo restaurado, sin copia de su ficha, la pide a IGDB al abrirla.
- El PRD se actualiza al aprobar la spec (§5 y la tabla de fases de §7).

## 9. Fuera de alcance

- Incluir las capturas en el respaldo, y descargarlas aparte en un ZIP (se valoró y se descartó en clarify).
- Ver el contenido del archivo antes de restaurar (basta la confirmación).
- Guardar o aplicar el idioma, el nombre visible o el email.
- Reemplazar todo, o elegir caso por caso qué entradas conservar.
- Actualizar una entrada existente con los datos del respaldo.
- Respaldos automáticos o programados, o guardarlos en la nube (Google Drive, Dropbox…).
- Cifrar el archivo con contraseña.
- Exportar a CSV, Excel o PDF, o importar desde otras apps (Backloggd, HowLongToBeat…).
- Restaurar desde la pantalla de inicio de sesión, sin cuenta.
- Borrar la cuenta.

## 10. Decisiones (clarify)

| # | Pregunta | Decisión | Motivo |
|---|---|---|---|
| P-1 | Fase del roadmap | Ampliación de la Fase 3, antes de la 4 (integración con IA) | Completa el MVP; no depende de la IA |
| P-2 | ¿Ver el contenido antes de restaurar? | No: basta un diálogo de confirmación (RF-6) | Restaurar solo añade, y el resumen final dice qué pasó |
| P-3 | Datos de los juegos del catálogo | Se guardan en el respaldo los de la Colección; restaurar no consulta IGDB (RF-8) | Funciona aunque IGDB esté caído; la ficha se completa al abrirla |
| P-4 | Marcapáginas | Se guardan; al restaurar, solo los de entradas añadidas, y los que no caben se omiten (RF-8) | Petición del usuario |
| P-5 | Idioma | No se guarda ni se aplica (RF-3, RF-8) | Es de cada cuenta |
| P-6 | Juegos o entradas eliminados en la cuenta | No cuentan como existentes: se añaden (RF-8) | Lo eliminado sigue su curso |
| P-7 | Nombre visible | No se guarda (RF-3) | Es de la cuenta y no debe cambiar otra |
| Extra | Descargar las capturas en un ZIP | Descartado (§9) | Valorado como factible, pero el usuario prefiere no hacerlo |

## 11. Preguntas abiertas

Ninguna. El tamaño máximo del archivo y el límite de restauraciones se fijan en el plan.
