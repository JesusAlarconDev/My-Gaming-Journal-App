# 013 — Capturas de las entradas · Tasks

- **Estado:** Implementadas

Leyenda: `[ ]` pendiente · `[x]` completada **y verificada**. No empezar sin aprobación de spec y plan. "CA n" remite a los criterios de aceptación de la spec (§6).

## Bloque A — Documentos base (plan §6)

- [x] A1. Escribir `specs/decisions/ADR-006-entry-captures-storage.md`: Cloudinary con recursos `authenticated` y URLs firmadas que no caducan, subida a través de la API, metadatos quitados por la API sin volver a comprimir, capturas sueltas hasta guardar y limpieza (24 h y tras la purga), puerto `CaptureStorage` con almacenamiento falso en los tests, alternativas (subida directa, S3, GridFS, disco) y qué costaría cambiar de proveedor. _Verif.: revisión del usuario._
- [x] A2. `data-model.md`: `EntryCapture`, `JournalEntry.captures` (sustituye a `images`), `captureIds` en la entrada (lista completa, opcional), entidad interna `Capture` y sus reglas (máximo 3, suelta hasta guardar, limpieza, deshacer devuelve las capturas). _Verif.: revisión del usuario._
- [x] A3. `architecture.md` (§3 decisión 13, §4, §5, §6 #10 decidido) y PRD (§5.1: las capturas se suben, hasta 3, se ven en grande). _Verif.: revisión del usuario._

## Bloque B — Configuración y prueba con la cuenta real (plan §2, §3.2)

- [x] B1. `config/env.ts`: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET` obligatorias y no vacías, `CLOUDINARY_FOLDER` opcional (`game-journal-dev`); `.env.example` con dónde están las claves en la consola y cómo activar las transformaciones estrictas (sin valores). _Verif.: `env.test.ts`: falta cada una, vacía, valor por defecto de la carpeta, y el mensaje no contiene valores._
- [x] B2. `services/captures/cloudinary/signedUrl.ts`: firma de URL (SHA-1 de `transformación/public_id` + secreto, base64 URL-safe, 8 caracteres) y las dos versiones (`thumbUrl` `c_fill,w_800,h_600/f_auto,q_auto`, `url` `c_limit,w_2560,h_2560/f_auto,q_auto`). _Verif.: `signedUrl.test.ts` con el ejemplo oficial (secreto `abcd` → `s--iDy_JeBq--`) y la forma exacta de las dos URLs._
- [x] B3. **(Necesita las claves de Cloudinary del usuario.)** `scripts/captureProbe.ts` (solo desarrollo, fuera de los tests): sube una imagen pequeña como `authenticated`, pide su URL firmada (debe responder `200`), la misma sin firma y con la firma alterada (deben responder `401`), comprueba `f_auto,q_auto`, intenta subir más de 10 MB para ver el límite real y la borra. Fijar en el adaptador lo que difiera (cómo se pide `authenticated` por REST). Si `authenticated` no está en el plan gratuito, **parar y consultar al usuario** (plan §2). _Verif.: el script imprime cada resultado; anotarlo aquí._ **Resultado (2026-12-03, cuenta del usuario, plan gratuito):** `authenticated` está disponible y se pide con el campo `type` del formulario, con autenticación básica; las dos versiones firmadas responden `200` (`f_auto,q_auto` funciona); sin firma, con la firma alterada, con otro tamaño y el original sin firma responden `401`; borrar responde `ok` y, si ya no existe, `200` con `not found`; un archivo de 11,3 MB se rechaza con `400` "Maximum is 10485760" (10 MB exactos, igual que `CAPTURE_MAX_BYTES`). Nada difiere del plan.

## Bloque C — Contratos (plan §3.1)

- [x] C1. `captures.ts`: `CAPTURE_LIMIT`, `CAPTURE_MAX_BYTES`, `CAPTURE_MAX_PIXELS`, `CAPTURE_REDUCED_SIDE`, `CAPTURE_SOURCE_MAX_BYTES`, `CAPTURE_TYPES`, exportadas. _Verif.: typecheck._
- [x] C2. `schemas/journal-entry.ts`: `entryCaptureSchema` (`id`, `url`, `thumbUrl`); `journalEntrySchema.images` → `captures` (máximo 3); `captureIds` opcional (máximo 3, sin repetidos) en `journalEntryInputSchema`, `journalEntryFieldsSchema` y `catalogEntryInputSchema`; tipos inferidos y exportados. _Verif.: `journal-entry.test.ts`: tipos (`expectTypeOf`), 4 ids → falla, repetidos → falla, ausente → válido (CA 3)._
- [x] C3. `errors.ts`: `image_too_large`, `unsupported_image` y `storage_unavailable`. _Verif.: typecheck (se completa `ERROR_STATUS` en G1)._

> Desde C2, la API y la web no compilan hasta adaptar `images` → `captures` (F2 y H1). Esos bloques se hacen seguidos; `typecheck` completo se exige al final de H1.

## Bloque D — El archivo de imagen en la API (RF-7, RF-8, RF-15; plan §3.2)

- [x] D1. `services/captures/imageFile.ts`: `sniffImage(bytes)` (JPEG, PNG, WebP por sus primeros bytes) e `imageSize(bytes, format)` (SOFn, IHDR, VP8/VP8L/VP8X; cabecera ilegible → imagen dañada). _Verif.: `imageFile.test.ts` con bytes construidos en el test: cada formato y su tamaño, un texto, un GIF, un PNG cortado a la mitad._
- [x] D2. `stripMetadata` para JPEG: quita `APP1` (Exif/XMP), `APP13` y comentarios, conserva `APP0`, `APP2` y `APP14`, y vuelve a escribir un Exif mínimo con la orientación si no era 1. _Verif.: tests: un JPEG con Exif (GPS) y XMP sale sin ellos; con orientación 6 conserva solo esa; el resultado se vuelve a leer con `imageSize` y los datos de imagen no cambian (CA 13)._
- [x] D3. `stripMetadata` para PNG (fuera `eXIf`, `tEXt`, `iTXt`, `zTXt`, `tIME`) y WebP (fuera `EXIF` y `XMP ` y sus marcas en `VP8X`, con el tamaño RIFF corregido). _Verif.: tests por formato: metadatos fuera, el resto de bloques intacto, `imageSize` igual._

## Bloque E — Almacenamiento (RF-14, RF-17; plan §3.2)

- [x] E1. `services/captures/storage.ts`: puerto `CaptureStorage` (`put`, `remove`, `urls`) y `StorageUnavailableError`. _Verif.: typecheck._
- [x] E2. `cloudinary/cloudinaryStorage.ts`: `put` (autenticación básica, `type=authenticated`, `public_id = <carpeta>/<randomUUID>`, `overwrite=false`, timeout 20 s), `remove` (`invalidate=true`; "no existe" también vale) y `urls` (B2). _Verif.: `cloudinaryStorage.test.ts` con `fetch` falso: URL, cabecera y cuerpo enviados; respuesta convertida a `publicId`; error, timeout y red → `StorageUnavailableError` sin el secreto en el mensaje; `remove` de algo que no existe no falla._
- [x] E3. `test/fakeCaptureStorage.ts`: en memoria, URLs `https://captures.test/<publicId>?size=…`, registro de lo borrado e interruptor "caído". `createApp` recibe `captures`; `test/api.ts` y `test/webServices.ts` le pasan el falso; `server.ts`, el de Cloudinary. _Verif.: `npm test -w @game-journal/api` sigue pasando._

## Bloque F — Modelo y servicios de la API (RF-4, RF-6, RF-14, RF-16, RF-17; plan §3.2)

- [x] F1. `models/Capture.model.ts`: `{ userId, publicId, width, height, bytes, entryId (null = suelta), createdAt }` con índices `{ userId, entryId }` y `{ entryId, createdAt }`. _Verif.: `models.test.ts`: lista de índices y valores por defecto._
- [x] F2. `JournalEntry.model.ts`: `images` → `captures: [{ captureId, publicId }]`; `toEntry(doc, storage)` devuelve `EntryCapture[]` en orden (un documento antiguo con `images` se lee sin capturas). Adaptar servicios, factorías (`insertEntry` con capturas opcionales, `insertCapture`) y tests existentes. _Verif.: `models.test.ts` (conversión, documento antiguo); `npm test` y `typecheck` de la API._
- [x] F3. `captures.service.uploadCapture(storage, userId, bytes)`: tamaño → `image_too_large`; formato o cabecera → `unsupported_image`; más de 25 MP → `image_too_large`; quita metadatos, sube y crea la captura suelta. _Verif.: `captures.service.test.ts` con el almacenamiento falso: cada error sin subir nada; lo subido ya no tiene Exif; documento creado suelto; almacenamiento caído → `StorageUnavailableError` y sin documento (CA 9, CA 10)._
- [x] F4. `attachCaptures(session, userId, entryId, captureIds)` en `createEntry`, `createEntryFromCatalog` y `updateEntry` (los dos primeros pasan a transacción): captura ajena, inexistente o de otra entrada → `invalid` con `details.captureIds`; las que salen de la lista se sueltan; sin `captureIds` al editar no cambia nada. _Verif.: tests: crear con 2, editar a 3, reordenar, quitar por la lista (queda suelta), captura de otro jugador o de otra entrada → `invalid` y nada escrito, entrada desde el catálogo con capturas (CA 3, CA 11)._
- [x] F5. `removeCapture(storage, userId, entryId, captureId)`: la quita y la suelta en una transacción, después intenta borrarla de Cloudinary; responde la entrada; entrada o captura ajenas → `not_found`. _Verif.: tests: la entrada sigue con las demás en orden; el falso registra el borrado; con el almacenamiento caído la entrada queda igual sin esa captura y la captura suelta (CA 6, CA 11)._
- [x] F6. Eliminar y restaurar una entrada, o su juego, conservan sus capturas. _Verif.: tests de `entries.service` y `games.service`: eliminar con capturas y restaurar las devuelve (CA 14)._
- [x] F7. `cleanUpCaptures(storage, now)`: borra las sueltas de más de 24 h y las de entradas que ya no existen; un fallo de Cloudinary las deja para la próxima. _Verif.: tests con fechas fijas: suelta de 25 h borrada y de 1 h no; de una entrada borrada de la base, borrada; de una entrada eliminada (aún restaurable), no; almacenamiento caído, se queda (CA 15)._

## Bloque G — Rutas, errores, límites y arranque de la API (RF-6 a RF-9, RF-14; plan §3.2)

- [x] G1. `ERROR_STATUS`: `image_too_large` 413, `unsupported_image` 415, `storage_unavailable` 503; `StorageUnavailableError` → `storage_unavailable` en el controlador. _Verif.: `errorHandler.test.ts` y typecheck de todos los workspaces._
- [x] G2. `POST /captures`: `authenticate` → límite `captures` → `express.raw({ limit: CAPTURE_MAX_BYTES })` solo en esta ruta; `Content-Type` no admitido → `unsupported_image`; el `413` de Express → `image_too_large`; `201` con `EntryCapture`. _Verif.: `captures.routes.test.ts`: JPEG, PNG y WebP válidos; un PNG enviado como `image/jpeg` se acepta; un texto como `image/jpeg` → 415; 10 MB + 1 → 413; sin sesión → 401; almacenamiento caído → 503 sin detalles (CA 9, CA 10)._
- [x] G3. Rutas de entradas con `captureIds` y `DELETE /entries/:id/captures/:captureId`. _Verif.: `entries.routes.test.ts`: crear, editar y desde el catálogo con capturas; 4 ids → `invalid`; quitar responde la entrada; id que no es `ObjectId` → `not_found` (CA 3, CA 6)._
- [x] G4. `rateLimits.ts`: `captures` (60 por hora y jugador); `TEST_RATE_LIMITS` lo sube. _Verif.: `rateLimits.test.ts` con el límite real: la 61.ª subida → `rate_limited`._
- [x] G5. Aislamiento y campos internos: `expectNoInternalFields` incluye `publicId` y `captureId`. _Verif.: `isolation.test.ts`: otro jugador no puede usar ni quitar capturas ajenas; ninguna respuesta lleva `publicId` (CA 11)._
- [x] G6. `server.ts`: `cleanUpCaptures` al arrancar y cada hora (`unref`), con un registro sin datos privados. _Verif.: test de la función que programa la limpieza (temporizadores simulados) y arranque manual de la API._

> **Notas de C–H1 (2026-12-03):** una captura no disponible se informa con la forma de detalles que ya existe, `details: [{ field: 'captureIds.<posición>' }]` (no `{ captureIds }`): H8 traduce la posición al id enviado. Al quitar metadatos solo se conservan bloques conocidos y se corta lo que sobra tras el final de la imagen (en PNG se pierde también la animación). Los casos de rutas de G3 y el límite de 60 subidas de G4 están en `captures.routes.test.ts`.

## Bloque H — Datos de la web (RF-1 a RF-9, RF-16; plan §3.3)

- [x] H1. Contratos en la web: `images` → `captures` en el mock (datos de ejemplo con ids), `store.ts`, `CaptureFrame`, `CaptureCarousel`, `EntryFirstPage`, `EditFirstPage`, `lib/book.ts` (`captureSlots` y pasos con el total real) y sus tests, sin cambiar aún el aspecto. _Verif.: `npm test -w @game-journal/web` y `npm run typecheck` en todos los workspaces._
- [x] H2. `services/types.ts` y `http/`: `CaptureService.upload(image: Blob)`, `captureIds` al crear y editar, `JournalService.removeCapture`; `client.ts` envía un `Blob` con su `type` (también al repetir tras renovar el token). _Verif.: `http.test.ts` con `fetch` falso: cuerpo binario y `Content-Type`, repetición tras `unauthorized` con el mismo `Blob`, cada código nuevo como `ServiceError`._
- [x] H3. Mock: `upload` con las reglas de tipo y tamaño, `removeCapture`, `captureIds` al crear y editar, `failCaptures(bool)`; `resetSampleData` lo restablece. _Verif.: `services.captures.test.ts`: los mismos casos que la API (máximo 3, ajena, quitar, eliminar y restaurar con capturas)._
- [x] H4. `lib/captureFile.ts`: `checkChosenFile` (tipo y 50 MB), `needsReduction`, `reducedSize`. _Verif.: `captureFile.test.ts`: tipos admitidos y no, 50 MB justos y uno más, 12 MB → reducir, 9 MB con 30 MP → reducir, 8K → 3840 de lado con su proporción, una pequeña no se agranda (CA 10)._
- [x] H5. `lib/prepareCapture.ts`: `createImageBitmap` + `canvas` → JPEG 0,9 si hace falta; si sigue pasando de 10 MB, `image_too_large`; si no hace falta, el archivo tal cual. _Verif.: test con `createImageBitmap` y `canvas` simulados (decide reducir o no y con qué tamaño); la reducción real, en K2 (manual)._
- [x] H6. `lib/entryDraft.ts`: `captures` en el borrador, `captureIds` en `draftToFields`, `isDirty` por ids. _Verif.: `entryDraft.test.ts`: desde una entrada, añadir y quitar cambian `dirty`, mismo orden = sin cambios._
- [x] H7. `hooks/useCaptureUploads` (+ `useJournalActions.uploadCapture/removeCapture`): huecos subiendo, error de la última subida, `isUploading`, resultado ignorado si la edición terminó. _Verif.: `useCaptureUploads.test.ts`: subida correcta añade al borrador; cada error con su clave de texto y el borrador intacto; dos subidas a la vez; terminar la edición durante una subida no la añade (CA 2, CA 9)._
- [x] H8. `useBookEditing`: `dirty` con subidas en curso; `save` espera; `invalid` con `details.captureIds` quita esas capturas y avisa; `removeCapture(id)` (guardada: servicio, fuera del borrador y de `initial`, recarga; sin guardar: solo el borrador; fallo: aviso y sigue). _Verif.: `useBookEditing.test.ts` con cada caso (CA 6, CA 7)._

> **Notas de H2–H8 (2026-12-03):** los huecos que se suben se identifican solo con una clave (el hueco lo decide la interfaz: capturas, después subidas y después libres). Al crear, `captureIds` va solo si hay capturas; al editar va siempre la lista completa. Los textos de error de las capturas (parte de I7) ya están en `es.ts` y `en.ts`.

> Las cifras de B3, G2, H4 y H5 (10 MB, 3840 px) son las de cuando se hicieron; I8 las sustituye.

## Bloque I — Interfaz de la web (RF-1 a RF-13, RF-18; plan §3.3)

- [x] I1. `components/ImageViewer.tsx` sacado de `ScreenshotGallery` (con `data-book-keys="off"`); `ScreenshotGallery` lo usa. _Verif.: `ImageViewer.test.ts(x)` (flechas con botones y teclado, vuelta, una sola imagen sin flechas, Escape, clic fuera y foco de vuelta) y los tests de `GameSheet` sin cambios._
- [x] I2. `CaptureFrame`: `onOpen` (botón "Ver captura N de {juego} en grande") y marco con aviso si la imagen no carga. _Verif.: `CaptureFrame.test.tsx`: nombre accesible, `onOpen`, `error` de la imagen → aviso._
- [x] I3. Leer (`EntryFirstPage`, `CaptureCarousel`): solo las capturas que hay, centradas y algo mayores con 1 o 2; nada sin capturas; carrusel sobre el total real; pulsar abre el visor. _Verif.: tests con 0, 1, 2 y 3 capturas, libro ancho y estrecho ("Captura 1 de 2", sin flechas con una); `JournalBook`: con el visor abierto `ArrowRight` no pasa la página (CA 4, CA 8)._
- [x] I4. `EditCaptures`: capturas (con `onOpen` y `RemoveCaptureButton` redondo, girado, 44 px de zona táctil), huecos subiendo (anillo con `motion-safe:`, `aria-busy`) y huecos libres ("Añadir captura N" + `input type="file"` oculto con `accept`; "+" con hover, foco y `pointer-coarse:`), región `aria-live` siempre montada. Lo usa `EditFirstPage`. _Verif.: `EditCaptures.test.tsx`: 3 huecos en una entrada nueva, elegir un archivo sube y coloca, anuncios, con 3 no hay hueco libre (CA 1, CA 2, CA 3, CA 5)._
- [x] I5. Quitar: la `x` abre `ConfirmDialog` (`destructive`, `busy`) con el texto según esté guardada o no; el foco va a la captura que ocupa su sitio o al hueco libre. _Verif.: tests de `EditCaptures`/`JournalBook.writing`: confirmar y cancelar en los dos casos, fallo del servicio, foco (CA 6)._
- [x] I6. `EditActions`: "Guardar" en `aria-disabled` con la nota mientras sube; salir con capturas añadidas pide confirmación. _Verif.: test de `JournalBook.writing` (CA 7)._
- [x] I7. Textos en `es.ts` y `en.ts` (añadir, quitar, ver, subiendo, añadida, errores con formatos y tamaños, confirmación, "Guardar" en espera, captura no disponible, imagen que no carga, `storage_unavailable` en `ErrorState`). _Verif.: `i18n.test.ts` y test de `ErrorState` (RF-18)._

> **Notas de I (2026-12-03):** un solo selector de archivos compartido por los huecos libres. Antes de elegir juego, los nombres de las capturas dicen "tu juego". En el libro estrecho, si al guardar una captura ya no está disponible, el libro vuelve a la página de las capturas. El aspecto lo revisa el usuario en K3.

### Cambio de límites (2026-12-03, spec P-1)

- [x] I8. `CAPTURE_MAX_BYTES` = 4 MB y `CAPTURE_REDUCED_SIDE` = 2560; los mensajes y comentarios del código dejan de decir 10 MB; tests al día. _Verif.: 4 MB justos pasan y un byte más → `image_too_large` (ruta, servicio, mock); un 4K de más de 4 MB → 2560 × 1440; `typecheck`, `lint`, `test`, `build` (CA 10)._
- [x] I9. ADR-006, `architecture.md` (decisión 13) y PRD §5.1 con los límites nuevos. _Verif.: ninguno presenta 10 MB o 3840 px como límite vigente._

## Bloque J — Contrato (plan §7)

- [x] J1. Test de contrato: subir un `Blob` con los servicios HTTP de la web, crear y editar con `captureIds`, leer `captures`, quitar una, `unsupported_image`, `image_too_large` y `storage_unavailable`, contra la API con el almacenamiento falso. _Verif.: `npm test -w @game-journal/api -- src/contract/webServices.contract.test.ts`._

## Bloque K — Verificación

- [x] K1. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y `npx prettier --check .` pasan. Ningún secreto en el repositorio ni en `apps/web/dist` (buscar `CLOUDINARY_API_SECRET` y el valor del secreto) (CA 17). _Verif.: comandos._
- [x] K2. **Manual con la cuenta real** (lo hace el usuario, o Claude con la API arrancada y el usuario mirando): activar las transformaciones estrictas; subir JPEG, PNG y WebP; una imagen de 8K (o de más de 4 MB) se reduce y se sube; un `.txt` renombrado a `.jpg` muestra su error; ver en grande y recorrer; quitar una guardada (se va al momento) y una sin guardar; la URL sin firma o con la firma alterada responde `401`; una foto con ubicación, descargada de su URL, no tiene Exif; la cuenta de demostración sube y quita (CA 9, CA 10, CA 12, CA 13, CA 16). _Verif.: checklist del usuario._
- [x] K3. **Revisión visual del usuario** a 360, 768 y 1280 px: huecos con "+" (ratón, teclado y táctil), animación de carga, la `x` girada, 1 o 2 capturas centradas (fijar el tamaño final, RF-10), entrada sin capturas (decidir si queda vacía o con marco, RF-11), fila de edición en 360 px, y con movimiento reducido (CA 1, CA 4). _Verif.: revisión visual del usuario; aplicar sus decisiones y anotarlas en la spec._
- [x] K4. Accesibilidad: todo con teclado (añadir, quitar, ver, visor), nombres accesibles con el número de captura, foco visible y tras quitar, anuncios con lector de pantalla, contraste de la `x` y del "+" comprobado (≥ 4.5:1 o, para iconos, ≥ 3:1). _Verif.: tests de I3–I6 y comprobación manual del usuario con lector de pantalla._
- [x] K5. Documentos: `CLAUDE.md` (variables `CLOUDINARY_*`, puerto y almacenamiento falso, limpieza, códigos nuevos, `captureProbe.ts`, piezas nuevas de la web), `README` (cuenta de Cloudinary), y el PRD §7 con la 013 hecha. _Verif.: revisión del usuario._
- [x] K6. Estados: spec `Implementada`, plan `Implementado`, tareas `Implementadas` (lo hace `/sdd-verify`). _Verif.: `/sdd-verify`._

> **Verificación (2026-12-03):** `typecheck`, `lint`, `build` y `prettier` pasan; tests: API 435, web 1727, contratos 86. K2, K3 y K4: comprobadas por el usuario; la entrada sin capturas y el tamaño con 1 o 2 se quedan como estaban. Contraste calculado: la "x" 13:1 (6,19:1 al pasar el ratón), el icono y el texto de los huecos 5,37:1, el "+" al pasar el ratón 4,57:1, los mensajes 6,16:1 o más.
