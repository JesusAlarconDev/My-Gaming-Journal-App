# 013 — Capturas de las entradas · Spec

- **Estado:** Aprobada
- **Fase:** 3 — Backend Integration

## 1. Objetivo

Que el jugador pueda subir hasta 3 capturas a cada entrada de su diario, verlas ampliadas y quitarlas, con las imágenes guardadas en Cloudinary y entregadas con URLs firmadas.

## 2. Contexto

Es la última feature de la Fase 3 y cumple el objetivo 3 del PRD ("guardar capturas e imágenes asociadas a cada experiencia"). Hoy el libro del diario muestra 3 marcos Polaroid por entrada (de una en una con el libro de ≤ 550 px, 002 RF-13), pero no se puede subir nada: `JournalEntry.images` llega siempre vacío desde la API y no es editable (003).

La ficha de un juego ya tiene un visor de capturas del catálogo (012): se pulsa una imagen, se ve grande y se recorre con flechas. Las capturas del jugador deben comportarse igual.

Esta spec decide el punto pendiente #10 de `architecture.md` (almacenamiento de imágenes).

### Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Almacenamiento | **Cloudinary** |
| Entrega | **URLs firmadas**. Una URL firmada no se puede adivinar ni alterar, pero no caduca sola: quien la tenga puede abrirla |
| Máximo por entrada | 3 capturas (las que el libro ya muestra) |
| Visor | Como el de las capturas del catálogo, con flechas izquierda y derecha |

## 3. User stories

- Como jugador, quiero añadir capturas de mi partida a una entrada para recordar momentos concretos.
- Como jugador, quiero ver cada captura en grande y pasar de una a otra con las flechas.
- Como jugador, quiero quitar una captura que ya no quiero.
- Como jugador, quiero que al leer mi diario aparezcan solo las capturas que subí, sin huecos vacíos entre ellas.
- Como jugador, quiero saber que mi imagen se está subiendo, y por qué falla si no se puede.
- Como jugador, quiero que mis capturas no revelen datos míos ni sean accesibles para otros jugadores de la app.

## 4. Requisitos funcionales

### Escribir y editar

**RF-1 Huecos.** En una entrada nueva y al editar, la primera página muestra siempre 3 posiciones: primero las capturas que haya y después los huecos libres, con su placeholder. Con una entrada nueva, los 3 huecos están vacíos.

**RF-2 Añadir.** Un hueco libre es un botón para elegir una imagen del dispositivo. Muestra un **"+"** al pasar el ratón y al recibir el foco del teclado. En dispositivos sin puntero (táctiles) el "+" está siempre visible.

**RF-3 Cargando.** Mientras una imagen se sube, su hueco muestra una animación sencilla de carga y no admite otra acción. Con movimiento reducido, se muestra el estado sin animación. El principio y el final de la subida se anuncian a los lectores de pantalla.

**RF-4b Momento de la subida.** La imagen se sube **al elegirla** (de ahí la animación) y se une a la entrada al guardar. Mientras haya una subida en curso, "Guardar" está deshabilitado.

**RF-4 Quitar.** Cada captura, solo al escribir o editar, tiene en su esquina superior derecha un botón **"x"** redondo, siempre visible, ligeramente girado como las Polaroid. Pulsarlo **siempre pide confirmación** (`ConfirmDialog`, `destructive`). Al confirmar, queda un hueco libre y las capturas siguientes avanzan una posición. No hay "Deshacer": la confirmación basta.

- **Captura ya guardada** en la entrada: al confirmar se quita y **se guarda al momento**, solo eso. El resto de lo que se esté editando sigue sin guardar hasta pulsar "Guardar". Si falla, se muestra el error y la captura sigue en su sitio.
- **Captura subida en esta edición y aún sin guardar** (o en una entrada nueva): al confirmar sale del borrador; no se guarda nada.

**RF-5 Guardar y descartar.** Las capturas **añadidas** son cambios del borrador: se unen a la entrada al **guardar**, y si se cancela o se descartan los cambios no se conservan. El aviso de cambios sin guardar tiene en cuenta las capturas añadidas. Las capturas guardadas que se quitan no dependen de "Guardar" (RF-4): cancelar la edición no las devuelve.

**RF-6 Máximo.** Una entrada tiene como mucho 3 capturas. Lo hace cumplir el servicio, no solo la interfaz.

### Validación

**RF-7 Formatos.** Se aceptan **JPEG, PNG y WebP**. Se comprueba el contenido real del archivo, no solo su extensión.

**RF-8 Peso y tamaño.** Lo que se sube pesa como mucho **4 MB** y tiene como mucho **25 megapíxeles** (una captura 4K tiene 8,3). El servicio lo hace cumplir.

**RF-8b Reducir antes de subir.** Si la imagen elegida pesa más de 4 MB o pasa de 25 MP, la web la **reduce en el navegador** antes de subirla: como mucho 2560 px en su lado mayor (lo más grande que muestra el visor), vuelta a comprimir. Las que cumplen los límites se suben tal cual. Si aun reducida pasara de 4 MB, se rechaza con un aviso. Para no agotar la memoria del dispositivo, no se aceptan archivos de más de **50 MB** (Suposición: valor por defecto, ajustable en el plan).

**RF-9 Errores.** Un formato no admitido, un archivo demasiado grande, una imagen dañada, un fallo de red o un fallo del almacenamiento muestran un mensaje que dice qué pasó (y, si es por tamaño o formato, qué se admite). El hueco vuelve a quedar libre y no se pierde nada de lo escrito en la entrada.

### Leer

**RF-10 Solo las subidas.** Al leer una entrada con 1, 2 o 3 capturas se muestran **solo esas**, sin placeholders. Con 1 o 2, en el libro ancho, van **centradas** y con el tamaño de una de tres o **un poco mayor**, para que se aprecie la imagen (el tamaño exacto se fija en la revisión visual). Con el libro estrecho se recorren solo las que hay y el indicador cuenta sobre ese total ("Captura 1 de 2"); con una sola no hay flechas ni indicador. Sustituye, para la lectura, a la regla de las 3 posiciones fijas de 002 RF-13.

**RF-11 Entrada sin capturas.** Al leer, primero se implementa **sin nada** en el sitio de las capturas; en la revisión visual el usuario decide si se queda así o vuelve el marco vacío decorativo de ahora.

### Visor

**RF-12 Ver en grande.** Pulsar una captura la abre en un visor como el de las capturas del catálogo (012): imagen completa sin recortar, flechas izquierda y derecha (botones y teclado) que dan la vuelta, posición "N de total", y cierre con la "x", Escape o pulsando fuera. Al cerrar, el foco vuelve a la captura. Con una sola captura no hay flechas. Funciona al leer y al editar.

**RF-13 Libro y visor.** Con el visor abierto, las flechas del teclado recorren las capturas y **no** pasan las páginas del libro.

### Datos

**RF-14 Privacidad.** Solo el dueño de la entrada puede obtener las direcciones de sus capturas desde la API, subirlas o quitarlas. Las imágenes se entregan con URLs firmadas y no son accesibles con una dirección sin firma.

**RF-15 Metadatos.** Las imágenes guardadas y las que se entregan no conservan metadatos EXIF (en particular, la ubicación).

**RF-16 Eliminar y deshacer.** Eliminar una entrada (o su juego) y deshacerlo devuelve la entrada con sus capturas.

**RF-17 Limpieza.** Los archivos que dejan de pertenecer a una entrada (quitados y guardados, subidos pero nunca guardados, o de una entrada purgada tras los 7 días) no quedan almacenados indefinidamente.

**RF-18 Textos.** Todo texto nuevo de la interfaz está en español y en inglés.

## 5. Requisitos no funcionales

- **Seguridad:** las claves de Cloudinary viven solo en el `.env` de la API; nunca llegan al navegador, a `.env.example` ni a git. Las subidas tienen un límite por jugador.
- **Rendimiento:** en el libro se cargan versiones reducidas de las capturas; la versión grande solo al abrir el visor.
- **Accesibilidad:** los botones de añadir, quitar y ver se usan con teclado, tienen nombre accesible (con el número de captura), foco visible y un objetivo táctil de al menos 44 px. Tras quitar una captura, el foco no se pierde. El giro del botón "x" y la animación de carga respetan `prefers-reduced-motion`.
- **Responsive:** funciona desde 360 px, con el libro de una y de dos páginas.
- **Estética:** Cozy Scrapbook, coherente con las Polaroid existentes.
- **Mantenibilidad:** el proveedor de almacenamiento queda detrás de una interfaz de la API, como el catálogo (012), para poder cambiarlo.
- **Tests:** no usan la red ni Cloudinary.

## 6. Criterios de aceptación

1. Una entrada nueva muestra 3 huecos vacíos; el "+" aparece con ratón y con foco, y está siempre visible en táctil.
2. Al elegir una imagen válida se ve la animación de carga y después la captura en su posición.
3. Con 3 capturas no queda ningún hueco para añadir, y la API rechaza una cuarta.
4. Guardar una entrada con 1 o 2 capturas y leerla muestra solo esas, centradas, con el libro ancho y con el estrecho.
5. Al volver a editarla aparecen las capturas con su "x" y los huecos libres con su "+".
6. La "x" siempre pide confirmación. Con una captura guardada, confirmar la quita de la entrada al momento (sigue quitada aunque luego se cancele la edición) sin guardar el resto del borrador; si falla, aviso y la captura sigue. Con una captura sin guardar, confirmar la saca del borrador. Cancelar el diálogo no cambia nada.
7. Salir con capturas añadidas sin guardar pide confirmación; cancelar la edición las descarta.
8. Pulsar una captura abre el visor; las flechas (botones y teclado) la recorren sin pasar páginas del libro; Escape cierra y devuelve el foco.
9. Un archivo de otro formato (también renombrado a `.jpg`), uno de más de 50 MB y un fallo de subida muestran su mensaje y no pierden el borrador.
10. Una imagen de más de 4 MB o de más de 25 MP se reduce antes de subirse (como mucho 2560 px de lado) y llega por debajo de los límites; una que ya los cumple se sube sin cambios.
11. Otro jugador no puede ver, añadir ni quitar capturas de una entrada ajena.
12. Una dirección de captura sin firma o con la firma alterada no entrega la imagen (checklist manual contra Cloudinary).
13. Una imagen con datos de ubicación se entrega sin ellos (checklist manual).
14. Eliminar una entrada con capturas y deshacer las recupera.
15. Los archivos sin entrada se eliminan según lo que fije el plan (RF-17).
16. La cuenta de demostración puede subir y quitar capturas como cualquier otra.
17. `build`, `lint`, `typecheck` y `test` pasan, y ninguna clave aparece en el bundle ni en el repositorio.

## 7. Casos límite

- Cancelar el selector de archivos sin elegir nada: no cambia nada.
- Pulsar "Guardar" mientras una imagen se está subiendo: no se puede, "Guardar" está deshabilitado hasta que termine (RF-4b).
- Quitar una captura guardada con otros cambios sin guardar en el borrador: se guarda solo la captura quitada; el aviso de cambios sin guardar sigue por lo demás.
- Quitar una captura guardada sin conexión o con la sesión caducada: aviso de error, la captura sigue.
- Quitar la última captura de una entrada: queda sin capturas (RF-11).
- Una imagen que tras reducirse sigue pasando de 4 MB: se rechaza con aviso.
- Salir de la página o pasar de entrada durante una subida: cuenta como cambio sin guardar y pide confirmación; si se sale, la subida se descarta (y su archivo se limpia, RF-17).
- Subir varias imágenes seguidas en huecos distintos: cada hueco muestra su propia carga; "Guardar" espera a todas.
- Elegir dos veces el mismo archivo, o volver a añadir uno recién quitado: se admite, como una captura más.
- Sesión caducada durante una subida: como cualquier otra petición (se renueva una vez; si no se puede, la sesión termina como en la 011).
- Cloudinary caído o sin cuota: el resto de la app sigue funcionando y las entradas se pueden guardar sin capturas nuevas.
- Una captura que no carga al leer: se muestra un marco con aviso, sin romper la página.
- Imágenes verticales, panorámicas o muy pequeñas: se recortan en el marco y se ven completas en el visor.
- Entrada nueva sobre un juego del catálogo que aún no está en la colección (012): las capturas se guardan con la misma operación.
- Crear una entrada que falla (`duplicate_entry` u otro error) con capturas ya subidas: el error se muestra como hoy y las capturas siguen en el borrador.

## 8. Dependencias

- Features 002, 003, 005, 011 y 012 implementadas.
- Una cuenta de Cloudinary del usuario (plan gratuito) y sus claves en `apps/api/.env`.
- Cambia el modelo de datos (cómo se guardan las capturas de una entrada y qué envía la web al guardarla): `data-model.md` se actualiza al aprobar la spec.
- Decisión arquitectónica (almacenamiento y entrega de imágenes): al aprobar la spec se escribe un **ADR-006** y se actualiza `architecture.md`.
- El plan debe comprobar en la documentación y en el panel de Cloudinary los límites del plan gratuito y cómo funcionan las URLs firmadas.

## 9. Fuera de alcance

- Más de 3 capturas por entrada.
- Vídeos, GIF animados y formatos HDR o poco comunes (JXR, AVIF, HEIC).
- Reordenar capturas, ponerles pie de foto, recortarlas o editarlas.
- Arrastrar y soltar, pegar del portapapeles y elegir varios archivos a la vez.
- Importar capturas desde Steam, PlayStation, Xbox o Nintendo.
- Foto de perfil y portadas propias de juegos.
- Mostrar las capturas fuera del libro (Dashboard, Colección, ficha).
- URLs que caduquen (autenticación por token o por cookie del proveedor).
- Despliegue y build de producción.

## 10. Decisiones (clarify)

| # | Pregunta | Decisión | Motivo |
|---|---|---|---|
| P-1 | Peso máximo | **4 MB** y 25 MP por imagen; las que los pasan **se reducen en el navegador** (como mucho **2560 px** de lado), las demás se suben tal cual (RF-8, RF-8b). Cambiada el 2026-12-03, durante la implementación (antes 10 MB y 3840 px) | Gastar menos cuota de Cloudinary: una captura normal pesa unos 1,8 MB, y el visor nunca muestra más de 2560 px. Reducir evita rechazar PNG en 4K |
| P-2 | Leer una entrada sin capturas | Se implementa sin nada y se decide en la revisión visual (RF-11) | El usuario quiere verlo antes de decidir |
| P-3 | Disposición con 1 o 2 capturas | Centradas, del tamaño de una de tres o un poco mayores (RF-10) | Que se aprecie la imagen sin romper el estilo de la página |
| P-4 | Momento de la subida | Al elegir la imagen; "Guardar" espera a que terminen (RF-4b) | La animación de carga tiene sentido y guardar es inmediato |
| P-5 | Cuenta de demostración | Puede subir capturas como cualquier otra (AC 16) | Es una cuenta normal |
| Extra | Quitar una captura | Siempre con confirmación; una captura guardada se quita y se guarda al momento, solo ella, sin "Deshacer"; una sin guardar sale del borrador (RF-4, RF-5) | Petición del usuario: quitar no debería depender de "Guardar"; la confirmación evita errores |

## 11. Preguntas abiertas

Ninguna. La disposición sin capturas (RF-11) y el tamaño exacto con 1 o 2 (RF-10) se fijan en la revisión visual.
