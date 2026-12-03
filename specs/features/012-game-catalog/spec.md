# 012 — Game Catalog (IGDB) · Spec

- **Estado:** Implementada
- **Fase:** 3 — Backend Integration

## 1. Objetivo

Que el jugador encuentre sus juegos en un **catálogo real** en lugar de escribirlos a mano: buscar en IGDB desde la Colección y desde el Diario, abrir la ficha de cualquier juego con toda la información que da el proveedor (incluidas las plataformas en las que está y los enlaces a sus tiendas) y **añadirlo a su colección**. La Colección pasa a ser lo que el jugador va reuniendo; tener un juego en la colección y tener su entrada en el diario son cosas distintas.

## 2. Contexto

- La investigación previa está en `specs/research/012-game-data-providers.md`: se elige **IGDB** (Twitch), consultado solo desde la API, con su Client ID y su Client Secret en `apps/api/.env`. El usuario confirmó la elección el 2026-12-02.
- **Situación actual (desde la 011):** los juegos son de cada jugador. Una cuenta nueva empieza vacía y la única forma de crear un juego es escribir una entrada en el Diario y elegir "Añadir «título» como juego nuevo" (`GameSearchCombobox`, `GameService.createGame(title)`). La cuenta de demostración tiene juegos porque los carga la semilla, que toma los datos de ejemplo del mock de la web. La Colección muestra todos los juegos del jugador, con o sin entrada ("Sin entrada"), y se busca, filtra y ordena en el cliente (004, `?q=&status=&genre=&sort=`). La ficha (`/collection/:gameId`, 006) muestra título, portada, descripción, géneros, plataformas, año y desarrollador, y "No especificado" en lo que falta.
- **Reglas actuales que esta feature toca:** el título de un juego es único por jugador (`duplicate_game`, sin distinguir mayúsculas ni acentos); eliminar un juego elimina su entrada y su marcapáginas y se puede deshacer (005); `Game` (en `contracts`) tiene `id`, `title`, `coverUrl?`, `platforms`, `genres`, `releaseYear?`, `developer?` y `description?`, y `data-model.md` reserva `externalId?`/`source?` para esta feature.
- **Pendiente desde la 008** (`data-model.md`, "Pendiente de confirmar"): los géneros se guardan como texto en español y se ven así con la interfaz en inglés. Se resuelve aquí para los juegos de IGDB (identificadores traducidos).
- **Documentos que cambian al aprobar** (esta spec contradice o cierra lo que dicen): `data-model.md` (`Game`, catálogo frente a colección, regla de títulos, "eliminar" pasa a "quitar de mi colección", pendiente del idioma de los géneros), `architecture.md` (§6, proveedor externo), PRD (§0 "Relación Collection ↔ Journal" deja de ser provisional; §5.2, §5.3; la cuenta demo ya no trae juegos) y `CLAUDE.md` (semilla, nuevas variables de entorno). Se crea **ADR-005** (proveedor de juegos: IGDB en la API, búsqueda en vivo y copia en la colección).

## 3. User stories

- Como jugador, quiero buscar un juego por su nombre desde la Colección y ver los resultados con su portada, año y plataformas, para reconocer el que busco.
- Como jugador, quiero abrir la ficha de un juego del catálogo con toda su información, aunque todavía no esté en mi colección.
- Como jugador, quiero ver en qué plataformas está disponible un juego e ir a su página en cada tienda.
- Como jugador, quiero añadir un juego a mi colección con un solo botón, desde los resultados o desde su ficha, y saber si ya lo tengo.
- Como jugador, quiero que mi colección crezca con los juegos que añado y escribir sus entradas cuando quiera.
- Como jugador, quiero, al escribir una entrada en el Diario, buscar el juego en el catálogo aunque no esté en mi colección, y que se añada solo al guardar.
- Como jugador, quiero quitar un juego de mi colección (y su entrada), con confirmación y la opción de deshacerlo, como hasta ahora.
- Como jugador, quiero seguir pudiendo apuntar un juego que no esté en el catálogo, escribiendo solo su título.
- Como jugador que usa la app en inglés, quiero ver los géneros en inglés, y en español con la app en español.
- Como jugador, quiero que mi colección y mi diario sigan funcionando aunque el catálogo no responda.
- Como desarrollador, quiero que la clave de IGDB no llegue nunca al navegador y que los tests no dependan de IGDB ni de la red.

## 4. Requisitos funcionales

### Catálogo (API)

**RF-1 Proveedor detrás de una interfaz.** La API accede a IGDB a través de un puerto propio (p. ej. `GameCatalogProvider`: buscar y leer un juego por id) con un adaptador para IGDB y otro falso para los tests. Ningún otro módulo conoce IGDB. El adaptador obtiene el token de aplicación de Twitch, lo guarda en memoria, lo renueva al caducar o ante un `401` de IGDB (una sola renovación compartida aunque fallen varias peticiones a la vez) y respeta el límite de IGDB (4 peticiones por segundo, 8 abiertas a la vez).

**RF-2 Configuración.** `IGDB_CLIENT_ID` e `IGDB_CLIENT_SECRET` se leen de `apps/api/.env` y se validan en `config/env.ts`; sin ellos la API no arranca y dice qué variable falta. `.env.example` los documenta sin valor. Los errores de arranque y los registros nunca imprimen el secreto ni el token.

**RF-3 Buscar en el catálogo.** Un endpoint autenticado (p. ej. `GET /api/v1/catalog/search?q=`) devuelve hasta 20 resultados: los **20 más conocidos** (más valoraciones en IGDB) entre las coincidencias, que deben ser **videojuegos ya publicados** (RF-27), con, para cada uno, su id de IGDB, título, portada, fecha de lanzamiento, plataformas y si **ya está en la colección del jugador** (y con qué id). Solo devuelve **juegos principales**, incluidos remakes, remasterizaciones y juegos ampliados (ni DLC, ni expansiones, ni ediciones, ni bundles, ni temporadas, ni mods, ni ports). La consulta se limpia y se valida (de 2 a 100 caracteres) y el texto se escapa antes de construir la consulta de IGDB, para que no pueda alterarla.

**RF-4 Ficha del catálogo.** Un endpoint autenticado (p. ej. `GET /api/v1/catalog/:igdbId`) devuelve la ficha completa de un juego del catálogo (RF-9) y si está en la colección del jugador (con su id). Un id desconocido, o que no sea un juego principal, un videojuego publicado (RF-27), es `not_found`.

**RF-5 Errores del proveedor.** Si IGDB o Twitch no responden, fallan o limitan (incluido su `429`), la API responde con un código nuevo, `provider_unavailable` (503), sin detalles internos. El resto de la API (colección, diario, marcapáginas) no depende de IGDB y sigue funcionando.

**RF-6 Límite por jugador.** Las búsquedas tienen un límite de peticiones por jugador (`rate_limited`, 429; el valor se fija en el plan), para que un solo jugador no agote el límite de IGDB.

**RF-27 Solo videojuegos publicados.** El catálogo no ofrece juguetes ni discos que IGDB registra como juegos: se descarta lo que solo salió en maquinitas LCD, consolas "plug & play", juguetes educativos (Leapster, V.Smile…), R-Zone, Digiblast o DVD/Blu-ray; un juego que además salió en una consola, ordenador o móvil se mantiene. Se descarta también lo que no tiene plataforma, lo que no tiene fecha y lo que aún no ha salido. Vale para la búsqueda, la ficha de catálogo, "Añadir" y los enlaces a juegos similares. Los juegos que ya están en una colección no cambian.

### Mi colección

**RF-7 Añadir a mi colección.** Un endpoint autenticado (p. ej. `POST /api/v1/games` con `{ igdbId }`) añade un juego del catálogo a la colección del jugador: la API lee la ficha en IGDB y guarda una **copia** de sus datos (RF-9) en el juego del jugador, con `source: 'igdb'`, el id de IGDB y la fecha de la copia. Añadir desde la Colección **no crea entrada**: el juego aparece como "Sin entrada".

**RF-8 Juegos propios.** Se sigue pudiendo crear un juego solo con su título (`source: 'custom'`) desde el Diario, como ahora. No tienen ficha de catálogo; su ficha muestra lo que tienen.

**RF-9 Datos de un juego del catálogo.** La ficha y la copia guardada incluyen, cuando IGDB los tiene (lo que falte no se muestra, o se muestra "No especificado" donde hoy ya se hace):

- Título, portada, fecha de lanzamiento completa (y el año para las tarjetas).
- Descripción (`summary`) e historia (`storyline`).
- Géneros, temas y modos de juego, guardados como **identificadores** y traducidos en la interfaz (RF-17).
- Plataformas en las que está disponible.
- Desarrolladoras y editoras.
- Serie o franquicia.
- Nota media de IGDB (de la crítica y/o de los usuarios, con el número de votos).
- Clasificación por edades (PEGI y ESRB).
- Tiempo para terminarlo (historia principal, con extras, al 100 %), si IGDB lo tiene.
- Capturas de pantalla (hasta 6), que se pueden ampliar (RF-29).
- Tráileres, como **enlaces** a su vídeo (sin incrustarlos), con su miniatura como vista previa (RF-30).
- Enlaces oficiales y de tiendas (RF-10).
- DLC y expansiones, como lista informativa (no se pueden añadir).
- Juegos similares, enlazados a su ficha de catálogo (se muestran 6 como máximo).

En la revisión de la ficha se puede decidir retirar alguno de estos bloques (decisión del usuario).

**RF-28 Datos en dos columnas.** En la ficha, la lista de datos (desarrolladora, fecha, géneros, plataformas…) va en dos columnas cuando hay sitio, también a 768 px (con la portada encima), y en una sola en el móvil. La portada va al lado de los datos solo en pantallas anchas.

**RF-29 Ver las capturas.** Pulsar una captura la abre ampliada en un diálogo, con botones de anterior y siguiente (también las flechas del teclado), que dan la vuelta al llegar al final, y su posición ("2 de 6"). Se cierra con su botón, con Escape o pulsando fuera, y el foco vuelve a la captura.

**RF-30 Vista previa de los tráileres.** Cada tráiler muestra la miniatura de su vídeo y su nombre; pulsar abre YouTube en otra pestaña. La miniatura se pide a `i.ytimg.com` sin indicar la página de origen.

**RF-10 Enlaces a tiendas.** La ficha muestra los enlaces que IGDB tiene para el juego (web oficial, Steam, GOG, Epic, itch.io, PlayStation Store, Microsoft Store/Xbox, Nintendo eShop…), cada uno con el nombre de la tienda **como texto** (sin logotipos de marca), abriendo en una pestaña nueva con `rel="noopener noreferrer"` e indicándolo al lector de pantalla. Solo se aceptan URLs `https:`; una tienda que la app no conoce se muestra con su dominio. Sin enlaces de afiliado ni precios.

**RF-11 Actualizar la copia.** Al abrir la ficha de un juego de IGDB de la colección, si su copia tiene más de 7 días la API la vuelve a pedir a IGDB y la actualiza sin que el jugador haga nada. Si IGDB falla, se muestra la copia que había, sin error. La Colección y el Diario nunca disparan esta actualización.

**RF-12 Quitar de mi colección.** "Eliminar juego" pasa a llamarse **"Quitar de mi colección"** y se comporta como en la 005: confirmación, quita también su entrada y su marcapáginas, y se puede deshacer. Un juego de IGDB quitado sigue en el catálogo y se puede volver a añadir. Deshacer se rechaza con `duplicate_game` si el jugador ya lo volvió a añadir.

**RF-13 Unicidad.** Dentro de la colección de un jugador, un juego de IGDB es único por su **id de IGDB** (dos juegos distintos pueden llamarse igual, p. ej. *Doom* de 1993 y de 2016). Los juegos propios son únicos por título **entre los propios**; un juego propio puede llamarse igual que un juego de IGDB de la colección.

### Interfaz: Colección

**RF-14 Buscador del catálogo en la Colección.** La Colección (`/collection`, **sin ruta nueva**) incluye un componente de búsqueda en el catálogo, distinto del buscador y los filtros de "mi colección". La búsqueda:

- Empieza a partir de 2 caracteres y espera a que el jugador deje de escribir (Suposición: 300 ms), o al pulsar Intro.
- Anuncia el número de resultados y los estados "Buscando…", "Sin resultados" y "El catálogo no responde" (con "Reintentar").
- Muestra cada resultado con portada, título, año y plataformas, un enlace a su ficha y el botón **"Añadir a mi colección"**, o **"En tu colección"** si ya lo está.
- Ordena los resultados **del más reciente al más antiguo** por fecha de lanzamiento.
- Vive en la dirección con un parámetro propio (Suposición: `?catalog=`), distinto de `q`, para que "Atrás" desde una ficha vuelva a los mismos resultados.

**RF-15 Ficha de catálogo.** Ruta nueva **`/collection/catalog/:igdbId`** (la navegación sigue marcando la Colección): muestra los datos de RF-9 y RF-10 y el botón "Añadir a mi colección". Si el juego ya está en la colección (al abrirla o al añadirlo), la app pasa a **`/collection/:gameId`** con `replace`. "Volver a la Colección" conserva la búsqueda.

**RF-16 Ficha de un juego de mi colección.** `/collection/:gameId` muestra los datos guardados con el mismo diseño que la ficha de catálogo y sus acciones de ahora ("Escribir entrada"/"Ver en el diario" y "Quitar de mi colección").

**RF-17 Géneros, temas y modos traducidos.** En los juegos de IGDB se guardan con un identificador estable (el `slug` de IGDB) y se muestran con `t('genre.<slug>')` (y equivalentes para temas y modos) en `es.ts` y `en.ts`. Un identificador sin traducción se muestra con el nombre de IGDB. Las plataformas, compañías y franquicias son nombres propios y no se traducen. El filtro de género de la Colección trabaja con identificadores (y con el texto de los juegos propios que lo tengan, RF-23).

**RF-18 Textos en otro idioma.** La descripción, la historia y los títulos de tráileres vienen en inglés: se muestran tal cual, con `lang="en"`, y con una nota breve ("Texto del catálogo, en inglés") cuando la interfaz está en español.

**RF-19 Colección vacía.** Una colección vacía invita a buscar en el catálogo ("Tu colección está vacía. Busca un juego para empezar") y lleva el foco al buscador.

### Interfaz: Diario

**RF-20 Buscar en el catálogo al escribir una entrada.** Al escribir una entrada nueva, el buscador de juegos del libro (`GameSearchCombobox`) muestra primero los juegos de la colección que coinciden y después los resultados del catálogo (con las mismas reglas que RF-14: 2 caracteres, espera, estados), aquí **ordenados por parecido** con lo escrito, no por fecha. Cada opción dice si el juego está **en tu colección** o si **se añadirá**. Se mantiene la opción "Añadir «título» como juego nuevo" (juego propio, RF-8). Un juego de la colección que ya tiene entrada no se puede elegir, como ahora.

**RF-21 Añadir al guardar.** Si el jugador elige un juego del catálogo que no está en su colección, junto al título aparece "Se añadirá a tu colección al guardar la entrada". El juego se añade **solo al guardar** la entrada, y la API lo hace en **una sola operación** (añadir el juego y crear su entrada): si falla, no queda ni el juego ni la entrada. Si el jugador cancela, no se añade nada. Si el juego ya se había añadido mientras tanto (otra pestaña), se usa ese y se crea la entrada; si ya tenía entrada, `duplicate_entry` como ahora.

**RF-22 Catálogo caído en el Diario.** Si el catálogo no responde, el buscador del libro sigue ofreciendo los juegos de la colección y la opción de crear un juego propio, y anuncia que el catálogo no está disponible.

### Datos, semilla y atribución

**RF-23 Juegos existentes.** Los juegos guardados antes de esta feature pasan a ser juegos propios (`source: 'custom'`) y conservan sus datos y sus entradas; sus géneros en texto se muestran tal cual (sin traducir). No hay script de migración ni enlace con IGDB.

**RF-24 Semilla.** La semilla crea la cuenta de demostración **sin juegos ni entradas**: se prueba buscando. Los datos de ejemplo del mock de la web siguen existiendo **solo para los tests** (adaptados a la nueva forma de `Game`).

**RF-25 Atribución.** El **pie de página de la app** muestra "Datos de juegos: IGDB.com" con un enlace a IGDB, en todas las vistas con sesión. Es un `footer` (landmark `contentinfo`) y respeta la navegación móvil inferior.

**RF-26 Textos.** Todos los textos nuevos en `es.ts` y `en.ts`.

## 5. Requisitos no funcionales

- **Seguridad:** el secreto y el token de IGDB solo viven en la API; el navegador solo habla con `/api/v1`. El texto de búsqueda se escapa antes de ir a IGDB. Las URLs que vienen de IGDB (portadas, capturas, tiendas, tráileres) se validan (`https:` y, para las imágenes, el dominio de IGDB) antes de guardarlas o mostrarlas.
- **Privacidad:** a IGDB solo llegan el texto buscado y los ids de juego; nunca datos del jugador. Los tráileres son enlaces, no vídeos incrustados. Su miniatura sí se carga de YouTube (`i.ytimg.com`, sin `Referer`), así que Google ve la petición de la imagen al abrir una ficha con tráileres.
- **Rendimiento:** una búsqueda responde en menos de 1 s en condiciones normales; no se lanza una petición por cada tecla y se descartan las respuestas que llegan tarde. La Colección, el Diario y la ficha de un juego de la colección **no** llaman a IGDB (salvo la actualización de RF-11). Las imágenes usan el tamaño adecuado de IGDB (miniatura en resultados, portada grande en la ficha) y `loading="lazy"`.
- **Disponibilidad:** si IGDB cae, solo fallan la búsqueda, la ficha de catálogo y "Añadir"; todo lo demás sigue igual.
- **Accesibilidad:** la búsqueda es un formulario con etiqueta y una región de resultados anunciada (`aria-live` educado; sin `role="alert"` si no hay error); los resultados se recorren con teclado; el buscador del libro sigue el patrón de combobox actual; portadas y capturas tienen `alt`; los enlaces externos lo dicen. Un único `h1` por vista y `useDocumentTitle`.
- **Responsive:** la búsqueda, la ficha y el pie funcionan desde 360 px.
- **Tests:** los tests de la web y de la API nunca llaman a IGDB ni a Twitch: usan el proveedor falso (API) y el mock (web). El adaptador de IGDB se prueba con un `fetch` falso (consulta construida, filtro de juegos principales, escape, renovación del token, errores, límite).
- **Estética:** Cozy Scrapbook; los resultados reutilizan la tarjeta polaroid y la ficha mantiene el estilo de la 006.

## 6. Criterios de aceptación

**Configuración y API**

1. Con `IGDB_CLIENT_ID` e `IGDB_CLIENT_SECRET` en `.env`, la API arranca; sin ellos, se niega a arrancar y dice qué variable falta, sin imprimir valores.
2. El token de Twitch se pide una vez, se reutiliza y se renueva tras caducar o ante un `401`, con una sola renovación aunque fallen varias peticiones (test del adaptador con `fetch` falso).
3. Un texto de búsqueda con comillas, punto y coma u otros caracteres especiales no altera la consulta de IGDB; la consulta pide solo juegos principales (test del adaptador).
4. Un texto de menos de 2 o más de 100 caracteres responde `invalid`; superar el límite de búsquedas responde `rate_limited`.
5. Con IGDB caído o respondiendo `429`, la búsqueda, la ficha de catálogo y "Añadir" responden `provider_unavailable` (503) sin detalles, y las rutas de juegos, entradas y marcapáginas responden como siempre.
6. Ninguna respuesta de la API contiene el secreto ni el token de IGDB, y los tests no usan la red.

**Colección y fichas**

7. Buscar "hollow" desde la Colección muestra resultados con portada, título, año y plataformas, y se anuncia el número de resultados. No aparecen DLC, ediciones ni bundles, **ni juguetes, discos o juegos sin publicar** (lo comprueba además el usuario con IGDB real). Van del más reciente al más antiguo, y Hollow Knight está entre ellos.
8. Con menos de 2 caracteres no se busca; escribir deprisa lanza una sola búsqueda; una respuesta antigua no sustituye a una más reciente.
9. Un resultado que ya está en la colección muestra "En tu colección"; los demás, "Añadir a mi colección".
10. "Añadir a mi colección" desde un resultado o desde la ficha lo añade sin entrada ("Sin entrada"), cambia el botón sin recargar y el juego aparece en la Colección con sus datos.
11. Añadir dos veces el mismo juego (dos pestañas) no crea dos copias: la segunda responde `duplicate_game` y la interfaz muestra que ya está.
12. Dos juegos de IGDB con el mismo título pueden estar a la vez en la colección; un juego propio puede llamarse igual que uno de IGDB; dos juegos propios no pueden llamarse igual.
13. `/collection/catalog/:igdbId` muestra los bloques de RF-9 que IGDB tenga y omite los que no; la navegación marca la Colección. Si el juego ya está en la colección, la dirección pasa a `/collection/:gameId`.
14. "Atrás" o "Volver a la Colección" desde una ficha de catálogo recupera la misma búsqueda.
15. Los enlaces a tiendas muestran el nombre de la tienda en texto, abren en otra pestaña con `rel="noopener noreferrer"` y anuncian que se abren en otra pestaña; una URL que no sea `https:` no se muestra. Los tráileres son enlaces.
16. Con la interfaz en inglés, los géneros, temas y modos de un juego de IGDB se ven en inglés; en español, en español; un identificador sin traducción se ve con el nombre de IGDB. El filtro de género funciona con ellos.
17. La descripción y la historia llevan `lang="en"`.
18. Al abrir la ficha de un juego de la colección con una copia de más de 7 días, sus datos se actualizan; si IGDB falla, se ve la copia sin error. Con una copia reciente, no se llama a IGDB.
19. Desde la ficha de un juego de la colección se escribe su entrada o se abre en el diario, como en la 006.
20. "Quitar de mi colección" pide confirmación, quita el juego, su entrada y su marcapáginas, y "Deshacer" lo devuelve; mientras está quitado, el buscador lo ofrece como "Añadir a mi colección".
21. Una colección vacía invita a buscar en el catálogo.

**Diario**

22. Al escribir una entrada nueva, el buscador del libro muestra juegos de la colección y del catálogo, y cada opción dice si está en la colección o se añadirá.
23. Elegir un juego del catálogo que no está en la colección muestra "Se añadirá a tu colección al guardar la entrada"; al guardar, el juego aparece en la Colección con su entrada; al cancelar, la colección no cambia.
24. Si guardar la entrada falla (p. ej. un valor no válido), el juego no queda añadido.
25. Con el catálogo caído, el buscador del libro sigue ofreciendo los juegos de la colección y crear un juego propio, y avisa de que el catálogo no está disponible.
26. Se puede seguir creando un juego propio por su título desde el Diario.

**Datos y pie**

27. Los juegos que existían antes de la feature siguen en la colección como juegos propios, con sus entradas, y sus géneros en texto se ven tal cual.
28. Sembrar deja la cuenta de demostración sin juegos ni entradas.
29. El pie de la app muestra la atribución a IGDB con enlace en todas las vistas con sesión, sin taparlo la barra inferior del móvil.

**Calidad**

30. La búsqueda, sus resultados, las fichas y el buscador del libro se usan por completo con teclado, sin errores de `jsx-a11y`; responsive desde 360 px (comprobación del usuario).
31. `build`, `lint`, `typecheck`, `test` y `prettier --check` pasan.
32. Los datos de la ficha van en dos columnas a 768 y 1920 px y en una a 360 px.
33. Una captura se abre ampliada, se pasa con los botones y las flechas del teclado, y al cerrar el foco vuelve a ella.
34. Cada tráiler muestra su miniatura y abre YouTube en otra pestaña.
35. La ficha muestra como máximo 6 juegos similares.

## 7. Casos límite

- **Juego sin portada, sin fecha o sin plataformas:** el resultado y la ficha usan la portada de reserva y omiten lo que falte ("No especificado" donde la 006 ya lo usa).
- **Juego sin publicar** (sin fecha o con fecha futura): no sale en el catálogo hasta que se publica (RF-27).
- **Búsqueda muy general:** solo salen los 20 más conocidos; un juego poco conocido se encuentra escribiendo más del título.
- **Juego quitado y vuelto a añadir antes de deshacer:** "Deshacer" responde `duplicate_game` y el aviso lo explica (como en la 005).
- **IGDB cambia o retira un juego** que ya está en una colección: la copia guardada sigue funcionando; la actualización de RF-11 que recibe `not_found` deja la copia como está. La ficha de catálogo de ese id responde `not_found`.
- **Juego similar o DLC sin ficha** (no es un juego principal o IGDB no lo devuelve): se muestra sin enlace.
- **Diario: el juego elegido del catálogo se añade desde otra pestaña antes de guardar:** se usa la copia existente y se crea la entrada (RF-21).
- **Diario: el juego elegido ya tiene entrada** (creada en otra pestaña): `duplicate_entry`, como ahora.
- **Token de Twitch caducado durante varias búsquedas simultáneas:** una sola renovación compartida.
- **IGDB responde `429`:** `provider_unavailable`, no `rate_limited` (que es el límite del jugador).
- **Texto de búsqueda vacío, de 1 carácter o de más de 100:** la web no busca; la API responde `invalid`.
- **Cambio de idioma con la ficha abierta:** los géneros cambian; la descripción no.
- **Juego propio con géneros en texto que coinciden con un identificador:** se muestran tal cual (RF-23); el filtro de género los agrupa por su texto.

## 8. Dependencias

- Features 004, 005, 006 (Colección, quitar y deshacer, ficha), 003 (buscador del libro) y 011 (sesión: todos los endpoints nuevos son autenticados).
- Una cuenta de Twitch con verificación en dos pasos y una aplicación registrada en la consola de desarrolladores (las crea el usuario; ver la investigación, §5).
- Comprobar en la documentación oficial de IGDB, durante el plan, los puntos marcados con ⚠️ en la investigación (límites, caché, atribución, categorías de `websites`, tipos de juego, *time to beat*).
- Ninguna dependencia nueva prevista: el adaptador usa `fetch` de Node. Si el plan propone alguna, se justifica allí.

## 9. Fuera de alcance

- Añadir DLC, expansiones, ediciones, bundles o temporadas (se muestran como información en la ficha, RF-9).
- Traducir automáticamente descripciones; pedir descripciones en español a otro proveedor (p. ej. la tienda de Steam).
- Precios, ofertas, enlaces de afiliado o disponibilidad en tiempo real.
- Incrustar vídeos o tráileres.
- Enlazar con IGDB un juego propio ya existente, o migrar los juegos existentes a IGDB.
- Actualizar a mano los datos de un juego ("Actualizar datos").
- Sincronizar con bibliotecas de Steam, PlayStation, Xbox… (PRD: no incluido inicialmente).
- Recomendaciones personalizadas (fase 4); los "juegos similares" de la ficha son los de IGDB, no una recomendación.
- Explorar el catálogo sin buscar (populares, novedades, por género).
- Listas además de la colección (p. ej. "deseados").
- Subida de capturas propias (013).

## 10. Decisiones

| # | Decisión | Motivo |
| --- | --- | --- |
| 1 | Proveedor: IGDB, solo desde la API | Catálogo más completo, portadas verticales, géneros con id y sin tope mensual (investigación). |
| 2 | Juegos de IGDB únicos por su id | Dos juegos distintos pueden compartir título. |
| 3 | Solo juegos principales (con remakes, remasterizaciones y juegos ampliados, decidido en el plan el 2026-12-02); DLC y demás, como información en la ficha | Mantener la colección limpia; en IGDB un remake no es "juego principal" y sin incluirlo no se podrían añadir juegos conocidos. |
| 4 | La ficha incluye todos los datos de RF-9; se revisan al verla | Petición del usuario: "todo eso originalmente". |
| 5 | Búsqueda segura (escape) y límite por jugador | Evitar alterar la consulta de IGDB y agotar su límite. |
| 6 | El buscador es un componente dentro de `/collection`, sin ruta nueva | Petición del usuario. |
| 7 | Ficha de catálogo en `/collection/catalog/:igdbId`; al estar en la colección pasa a `/collection/:gameId` | Un juego no añadido solo tiene id de IGDB; colgar de la Colección mantiene la navegación marcada. |
| 8 | Colección y entrada son cosas distintas: añadir desde la Colección no crea entrada; elegir un juego del catálogo en el Diario lo añade y crea la entrada al guardar | Petición del usuario. |
| 9 | En el Diario, nota "Se añadirá a tu colección al guardar" en lugar de diálogo; se añade solo al guardar, en una operación | No interrumpe la escritura y no deja juegos sueltos si se cancela. |
| 10 | La copia guardada se actualiza al abrir la ficha si tiene más de 7 días | Datos al día sin llamar a IGDB desde la Colección ni el Diario. |
| 11 | Juegos existentes: pasan a juegos propios, sin migración | No hay producción; los datos son de desarrollo. |
| 12 | Juegos propios únicos por título entre los propios; pueden coincidir con uno de IGDB | Petición del usuario. |
| 13 | La cuenta demo empieza vacía | Decisión del usuario; se prueba buscando. |
| 14 | Atribución a IGDB en el pie de la app | Petición del usuario. |
| 15 | Enlaces a tiendas como texto, `https:`, sin logotipos, afiliados ni precios | Enlazar a una página pública es la práctica habitual; se evita usar marcas ajenas. |
| 16 | Solo videojuegos, filtrados por plataforma (RF-27) | La prueba con IGDB real (2026-12-02) trajo maquinitas LCD, "plug & play" y discos como juegos principales. |
| 17 | Los 20 más conocidos; por fecha en la Colección y por parecido en el Diario | Ordenar todas las coincidencias por fecha escondía los conocidos (Hollow Knight quedaba en el puesto 90). |
| 18 | Los juegos sin publicar o sin fecha no se muestran | Decisión del usuario. |

## 11. Preguntas abiertas

Ninguna. Los puntos ⚠️ de la investigación se comprueban en el plan (§8).
