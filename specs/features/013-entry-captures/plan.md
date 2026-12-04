# 013 — Capturas de las entradas · Plan

- **Estado:** Implementado
- **Spec:** `spec.md` (Aprobada)

## 1. Enfoque

La subida pasa **siempre por la API**: el navegador nunca habla con Cloudinary ni conoce sus claves. La API comprueba el archivo, le quita los metadatos, lo guarda en Cloudinary como recurso `authenticated` y responde con URLs firmadas. Una captura subida queda **suelta** hasta que se guarda la entrada que la usa; lo que queda suelto se limpia solo.

Orden de construcción (de abajo arriba, para verificar cada bloque sin la red):

1. **Documentos base y prueba con la cuenta real.** ADR-006, `data-model.md`, `architecture.md`, PRD y `CLAUDE.md`. Un script de prueba (`captureProbe.ts`, como `igdbProbe.ts`) confirma con la cuenta del usuario lo que la documentación no deja claro (§2).
2. **Contratos.** `EntryCapture`, `captureIds` en las entradas, límites y códigos de error nuevos.
3. **API.** Lectura y limpieza del archivo (formato, tamaño, metadatos), puerto `CaptureStorage` con el adaptador de Cloudinary y uno falso para los tests, modelo `Capture`, rutas, cambios en las entradas y la limpieza periódica.
4. **Web, datos.** Servicios (HTTP y mock), cambio de `images` a `captures` en todas las vistas, reducción en el navegador y los hooks de subida y borrado.
5. **Web, interfaz.** Huecos de edición (`+`, carga, `x` con confirmación), lectura (solo las subidas, centradas), visor compartido y textos.
6. **Contrato y verificación.** Test de contrato con el almacenamiento falso, prueba manual con Cloudinary real y revisión visual del usuario (RF-10, RF-11).

## 2. Datos de Cloudinary comprobados

Leído en la documentación oficial el 2026-12-03 ([firmas de URL](https://cloudinary.com/documentation/delivery_url_signatures), [firmas](https://cloudinary.com/documentation/authentication_signatures), [control de acceso](https://cloudinary.com/documentation/control_access_to_media), [upload](https://cloudinary.com/documentation/image_upload_api_reference), [destroy](https://cloudinary.com/documentation/image_upload_api_reference_destroy_by_public_id.md)):

- **URL firmada:** se firma la cadena `transformación/…/public_id` (lo que va detrás de la firma en la URL) seguida del API secret, con SHA-1, en base64 *URL-safe*, y se toman **los 8 primeros caracteres**: `https://res.cloudinary.com/<cloud>/image/authenticated/s--XXXXXXXX--/c_fill,w_300,h_250/<public_id>`. La documentación da un ejemplo comprobable (secreto `abcd` → `s--iDy_JeBq--`), que será un test.
- **Recursos `authenticated`:** el original y todas sus versiones exigen la firma; una firma que no coincide responde `401`. Las URLs firmadas **no caducan** (las que caducan, por token o cookie, son del plan Advanced o superior: fuera de alcance, como dice la spec).
- **Llamadas de servidor** (subir y borrar): admiten **autenticación básica** HTTP con la API key y el secret, sin firmar la petición. Subir: `POST https://api.cloudinary.com/v1_1/<cloud>/image/upload` con `file`, `type=authenticated`, `public_id`, `overwrite=false`. Borrar: `POST …/image/destroy` con `public_id`, `type` e `invalidate=true`; responde `{ "result": "ok" }`.
- **Transformaciones estrictas** (consola → Security): con ellas solo se generan versiones con URL firmada. Se activan en la prueba manual.

**No se pudo confirmar**, y lo comprueba la primera tarea con la cuenta real (`captureProbe.ts`):

- que `type=authenticated` está disponible en el plan gratuito (la documentación no lo restringe);
- cómo se indica `authenticated` en la subida por REST (parámetro `type` o en la ruta);
- el peso máximo real del plan gratuito (10 MB según varias fuentes) y si `f_auto,q_auto` funciona con URLs firmadas;
- qué hace Cloudinary con los metadatos (la documentación no lo dice). Por eso **la API los quita antes de subir** y no depende de Cloudinary para ello (RF-15).

Si `authenticated` no estuviera en el plan gratuito, la alternativa es `private` (el original solo se descarga firmado; las versiones transformadas sí son públicas si se conoce la URL). Eso cambiaría RF-14 y se consultaría con el usuario antes de seguir.

## 3. Cambios por área

### 3.1 Contratos (`packages/contracts`)

`captures.ts` (constantes compartidas por la web y la API):

```ts
CAPTURE_LIMIT = 3
CAPTURE_MAX_BYTES = 4 * 1024 * 1024           // lo que llega a la API
CAPTURE_MAX_PIXELS = 25_000_000
CAPTURE_REDUCED_SIDE = 2560                   // lado mayor tras reducir en el navegador
CAPTURE_SOURCE_MAX_BYTES = 50 * 1024 * 1024   // lo más grande que la web acepta elegir
CAPTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
```

`schemas/journal-entry.ts`:

```ts
EntryCapture = { id: string; url: string; thumbUrl: string }   // url: grande (visor); thumbUrl: el marco del libro
JournalEntry.images  →  JournalEntry.captures: EntryCapture[]   // en orden; como mucho CAPTURE_LIMIT
captureIds: z.array(objectIdLike).max(CAPTURE_LIMIT) + sin repetidos   // en JournalEntryInput, campos de edición y catalogEntryInput
```

- `captureIds` es **la lista completa y ordenada** de capturas de la entrada. Es opcional: al crear, sin ella no hay capturas; al editar, sin ella no cambian (así un cliente antiguo no las borra).
- `errors.ts`: códigos nuevos `image_too_large` (413), `unsupported_image` (415) y `storage_unavailable` (503).
- Tests de tipos (`expectTypeOf`) y de esquema (máximo 3, sin repetidos).

### 3.2 API (`apps/api`)

**Configuración.** `config/env.ts` añade `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET` (obligatorios, como los de IGDB) y `CLOUDINARY_FOLDER` (opcional, `game-journal-dev` por defecto, para separar entornos). `.env.example` los documenta **sin valores** y explica dónde están en la consola de Cloudinary y cómo activar las transformaciones estrictas. `server.ts` crea el adaptador y se lo pasa a `createApp({ …, captures })`. Los tests pasan el almacenamiento falso.

**El archivo** (`services/captures/imageFile.ts`; código puro sobre `Buffer`, sin dependencias):

| Función | Qué hace |
| --- | --- |
| `sniffImage(bytes)` | Formato por los primeros bytes (JPEG `FF D8 FF`, PNG `89 50 4E 47…`, WebP `RIFF….WEBP`); la extensión y el `Content-Type` no cuentan (RF-7). |
| `imageSize(bytes, format)` | Ancho y alto de la cabecera: `SOFn` en JPEG, `IHDR` en PNG, `VP8 `/`VP8L`/`VP8X` en WebP. Una cabecera que no se puede leer es una imagen dañada. |
| `stripMetadata(bytes, format)` | Quita los metadatos **sin volver a comprimir** (RF-8b: lo que cumple los límites se sube tal cual). JPEG: fuera los segmentos `APP1` (Exif/XMP), `APP13` (IPTC) y los comentarios; se conservan `APP0`, `APP2` (perfil de color) y `APP14`. Si la foto tenía una **orientación** distinta de la normal, se vuelve a escribir un Exif mínimo con solo ese dato, para que no salga girada. PNG: fuera `eXIf`, `tEXt`, `iTXt`, `zTXt` y `tIME`. WebP: fuera los bloques `EXIF` y `XMP ` y sus marcas en `VP8X`. |

Cada función tiene tests con imágenes pequeñas hechas en el propio test (bytes construidos a mano), incluida una con GPS en el Exif que sale sin él.

**Almacenamiento** (`services/captures/`; ningún archivo importa Express):

| Archivo | Contenido |
| --- | --- |
| `storage.ts` | Puerto `CaptureStorage { put(bytes, format): Promise<string /* publicId */>; remove(publicId): Promise<void>; urls(publicId): { url; thumbUrl } }` y `StorageUnavailableError`. |
| `cloudinary/cloudinaryStorage.ts` | `put`: `POST …/image/upload` con autenticación básica, `type=authenticated`, `public_id = <folder>/<randomUUID>` y `overwrite=false`; timeout de 20 s. `remove`: `POST …/image/destroy` con `invalidate=true`; "not found" también vale (ya no está). Cualquier otro fallo, `StorageUnavailableError`, sin el secreto en el mensaje. |
| `cloudinary/signedUrl.ts` | `signedUrl(cloudName, secret, transformation, publicId)` según §2, con el ejemplo de la documentación como test. Dos versiones: `thumbUrl` = `c_fill,w_800,h_600/f_auto,q_auto` (el marco 4:3, nítido en pantallas de alta densidad) y `url` = `c_limit,w_2560,h_2560/f_auto,q_auto` (el visor). Las URLs se calculan al responder, no se guardan: cambiar los tamaños no exige migrar nada. |
| `test/fakeCaptureStorage.ts` | Guarda en memoria, da URLs `https://captures.test/<publicId>?size=…`, cuenta lo borrado y tiene un interruptor "caído". |

**Modelo.**

- `models/Capture.model.ts` (colección nueva, interna): `{ userId, publicId, width, height, bytes, entryId: ObjectId | null, createdAt }`. Índices: `{ userId, entryId }` y `{ entryId, createdAt }` (para la limpieza).
- `JournalEntry`: `images` se sustituye por `captures: [{ captureId, publicId }]` (subdocumentos, en orden). Así leer las entradas sigue siendo **una sola consulta**: la URL se firma a partir del `publicId` que ya trae la entrada. `toEntry(doc, storage)` devuelve `EntryCapture[]`. Los documentos antiguos con `images` se leen como sin capturas (no hay datos de producción).

**Servicios.**

- `captures.service.ts`:
  - `uploadCapture(storage, userId, bytes)`: comprueba tamaño (`image_too_large`), formato y cabecera (`unsupported_image`) y megapíxeles (`image_too_large`), quita los metadatos, sube y crea el `Capture` suelto. Responde `EntryCapture`.
  - `attachCaptures(session, userId, entryId, captureIds)`: dentro de la transacción de guardar la entrada. Cada id tiene que ser una captura del jugador, suelta o ya de esta entrada; si no, `invalid` con `details: { captureIds: [los que fallan] }` (la web los quita del borrador y lo dice). Las que dejan de estar en la lista se sueltan. Devuelve los subdocumentos para la entrada.
  - `removeCapture(storage, userId, entryId, captureId)`: en una transacción, la quita de la entrada y la suelta; después, fuera de la transacción, intenta borrarla de Cloudinary (si falla, la limpieza lo reintenta). Responde la entrada. `not_found` si la entrada o la captura no son suyas.
  - `cleanUpCaptures(storage, now)`: borra de Cloudinary y de la base (1) las capturas sueltas de más de **24 horas** y (2) las de entradas que ya no existen (purgadas a los 7 días, RF-17, o borradas por la semilla). Un fallo de Cloudinary deja la captura para la próxima vez.
- `entries.service.ts`: `createEntry`, `createEntryFromCatalog` y `updateEntry` aceptan `captureIds` y llaman a `attachCaptures` en su transacción (`createEntry` y `updateEntry` pasan a usar `inTransaction`). Eliminar y restaurar una entrada no tocan sus capturas: siguen unidas a la entrada eliminada, así que deshacer las recupera (RF-16).
- `server.ts`: ejecuta `cleanUpCaptures` al arrancar y cada hora (`setInterval(…).unref()`); fuera de `createApp`, así los tests no lo arrancan. Lo registra en la consola sin datos privados.

**Rutas** (detrás de `authenticate`):

| Ruta | Respuesta |
| --- | --- |
| `POST /captures` | Cuerpo = los bytes de la imagen (`Content-Type: image/jpeg\|png\|webp`), leído con `express.raw({ limit: CAPTURE_MAX_BYTES })` **solo en esta ruta**, después de `authenticate` y del límite por jugador. `201` con `EntryCapture`. Pasarse del límite (`413` de Express) se traduce a `image_too_large`; otro `Content-Type`, a `unsupported_image`. |
| `POST /entries`, `PUT /entries/:id`, `POST /entries/from-catalog` | Aceptan `captureIds`. |
| `DELETE /entries/:id/captures/:captureId` | `200` con la entrada sin esa captura. |

**Errores y límites.** `ERROR_STATUS` gana los tres códigos nuevos; `StorageUnavailableError` → `storage_unavailable` en el controlador. `rateLimits.ts` añade `captures` (Suposición: 60 subidas por hora y jugador, `keyGenerator: req.userId`), y `TEST_RATE_LIMITS` lo sube. `expectNoInternalFields` añade `publicId` y `captureId` a los campos que no deben salir.

### 3.3 Web (`apps/web`)

**Servicios** (`services/types.ts`, `http/`, `mock/`):

- `CaptureService` nuevo: `upload(image: Blob): Promise<EntryCapture>`. Errores: `image_too_large`, `unsupported_image`, `storage_unavailable`, `rate_limited`.
- `JournalService`: `createEntry`, `createEntryFromCatalog` y `updateEntry` envían `captureIds`; nuevo `removeCapture(entryId, captureId): Promise<JournalEntry>`.
- `http/client.ts`: si el cuerpo es un `Blob`, lo envía tal cual con su `type` como `Content-Type` (en lugar de JSON). La renovación del token reenvía el mismo `Blob`. Sigue sin importar `@/`.
- **Mock** (solo tests): `upload` aplica las mismas reglas por tipo y tamaño (no lee píxeles) y devuelve URLs de `/mock/captures/`; `failCaptures(bool)` fuera de la interfaz; los datos de ejemplo pasan de `images` a `captures` con ids.

**Lógica pura** (`lib/`):

- `lib/captureFile.ts`: `checkChosenFile(file)` (tipo admitido y ≤ 50 MB) y `needsReduction(bytes, width, height)`; `reducedSize(width, height)` (lado mayor ≤ 2560, sin agrandar y ≤ 25 MP).
- `lib/prepareCapture.ts`: lo que necesita el navegador. Decodifica con `createImageBitmap` (que aplica la orientación), y si `needsReduction`, dibuja en un `canvas` del tamaño reducido y lo exporta como **JPEG de calidad 0,9** (todos los navegadores lo saben hacer; WebP no en Safari). Si aun así pasa de 4 MB, `image_too_large`. Lo demás se sube tal cual. Happy-dom no tiene `canvas`: los tests de vistas lo sustituyen con `vi.mock`, y la reducción real se comprueba a mano.
- `lib/entryDraft.ts`: `EntryDraft.captures: EntryCapture[]` (las de la entrada y las ya subidas); `draftFromEntry` las copia, `draftToFields` añade `captureIds`, e `isDirty` compara los ids.
- `lib/book.ts`: `captureSlots` y `canStepCapture/stepCapture` reciben el total (1 a 3) en lugar de suponer siempre 3.

**Hooks:**

- `hooks/useCaptureUploads`: los huecos que se están subiendo (`{ key, slot }`), el error de la última subida (código → texto) y `isUploading`. `add(file)`: comprueba con `checkChosenFile`, prepara, sube y, al terminar, añade la captura al borrador con `setField`. Si el libro sale de la edición, las subidas en curso se ignoran al terminar (contador de sesión, como `useCatalogSearch`).
- `useBookEditing`:
  - `dirty` también es verdadero mientras haya subidas en curso (salir pide confirmación).
  - `save` no hace nada con `isUploading`; ante `invalid` con `details.captureIds`, quita esas capturas del borrador y muestra "Una captura ya no estaba disponible; vuelve a añadirla".
  - `removeCapture(id)`: si la captura era de la entrada guardada (`initial.captures`), llama a `actions.removeCapture(entryId, id)` y, al responder, la quita **del borrador y de `initial`** (así no cuenta como cambio sin guardar) y recarga el libro (`onSaved`). Si falla, aviso y la captura sigue. Si no estaba guardada, solo sale del borrador.
- `hooks/useJournalActions` añade `removeCapture` y `uploadCapture`.

**Componentes:**

- `components/ImageViewer.tsx`: el `Viewer` de `ScreenshotGallery`, sacado a un componente propio (ya hay dos usos). Recibe `urls`, `index`, `altFor(n)`, `label` y `onClose`. Lleva `data-book-keys="off"`: el oyente de teclas del libro es nativo y está en un ancestro, así que recibe la tecla **antes** que el `onKeyDown` de React del visor; sin esa marca, las flechas pasarían también la página (RF-13). `ScreenshotGallery` lo usa sin cambiar su comportamiento.
- `features/journal/CaptureFrame.tsx`: acepta `onOpen` (la imagen pasa a ser un botón "Ver captura 2 de Hades en grande") y muestra un marco con aviso si la imagen no carga (`onError`).
- `features/journal/EditCaptures.tsx` (escribir y editar), en una fila de 3, también con el libro estrecho (Suposición; la revisión visual dirá si en 360 px hay que apilarlas):
  - **Captura:** `CaptureFrame` con `onOpen` y, en la esquina superior derecha, `RemoveCaptureButton`: redondo, `bg-paper` con borde y sombra de papel, icono `X` de `lucide-react`, girado `motion-safe:rotate-6` en el sentido contrario al marco, 32 px visibles con una zona táctil de 44 px (pseudo-elemento) y nombre "Quitar captura 2".
  - **Subiendo:** el marco con un anillo que gira (`motion-safe:animate-spin`; con movimiento reducido, el texto "Subiendo…" sin animación) y `aria-busy`.
  - **Hueco libre:** un `button` "Añadir captura 3" que abre un `input type="file"` oculto (`accept` con los tres tipos). El "+" aparece con `group-hover` y `group-focus-visible`, y siempre en pantallas táctiles (variante `pointer-coarse:` de Tailwind v4).
  - Debajo, una región `aria-live` siempre montada: "Subiendo captura…", "Captura añadida" y los errores (formato, tamaño, servidor, sin conexión).
  - La `x` abre `ConfirmDialog` (`destructive`, `busy` mientras se borra): "¿Quitar esta captura?" con "Se borrará de la entrada ahora mismo." o "No se añadirá a la entrada.". Tras quitarla, el foco va a la captura que ocupa su sitio o al hueco libre.
- `features/journal/EntryFirstPage.tsx` (leer): solo las capturas que hay. Libro ancho: `flex justify-center` con cada marco de un ancho de algo más que un tercio con 1 o 2 (Suposición: `basis-[38%]`; el valor final lo fija la revisión visual) y un tercio con 3. Sin capturas, nada (RF-11, a revisar). Libro estrecho: `CaptureCarousel` sobre el total real, sin flechas con una sola. Pulsar una abre `ImageViewer` con las `url` grandes.
- `EditFirstPage` usa `EditCaptures`; `EditActions` recibe `uploading` y deja "Guardar" en `aria-disabled` con la nota "Esperando a que terminen de subirse las capturas".

**Textos** (`es.ts` y `en.ts`): añadir, quitar y ver captura (con número y título), subiendo, añadida, los mensajes de cada error (con "JPEG, PNG o WebP" y "hasta 50 MB"), la confirmación de quitar, la nota de "Guardar" en espera, la captura no disponible y la que no carga, y `storage_unavailable` en `ErrorState` ("No se pueden guardar imágenes ahora mismo").

## 4. Decisiones técnicas

| Decisión | Justificación | Alternativa descartada |
| --- | --- | --- |
| Subir a través de la API | La API comprueba el contenido real y quita los metadatos antes de guardar (RF-7, RF-15); las claves nunca salen del servidor; los tests no necesitan Cloudinary. | Subida directa del navegador a Cloudinary con una firma de la API (no se puede comprobar ni limpiar el archivo antes de guardarlo). |
| Cuerpo binario (`express.raw`) en `POST /captures` | Una imagen por petición; viene con Express, sin dependencia. | `multipart/form-data` con `multer` (otra dependencia para un solo archivo). |
| Adaptador propio con `fetch` y `node:crypto` | Son tres operaciones (subir, borrar, firmar URL); igual que el adaptador de IGDB. La firma se prueba con el ejemplo oficial. | SDK `cloudinary` (dependencia grande para tres llamadas). |
| Metadatos quitados por la API, sin volver a comprimir | Cumple RF-15 sin depender de Cloudinary (su documentación no lo garantiza) y respeta "se suben tal cual" (RF-8b). | `sharp` (nativa, grande, y vuelve a comprimir); confiar en Cloudinary. |
| Reducir en el navegador a JPEG 0,9 con `canvas` | Plataforma; JPEG lo exportan todos los navegadores; `createImageBitmap` aplica la orientación. | WebP (Safari no lo exporta); reducir en la API (subiría hasta 50 MB por la red). |
| Máximo propio de 4 MB (el plan gratuito admite 10) y reducción a 2560 px | Gasta menos cuota; 2560 px es lo más grande que muestra el visor, así que en la app no se nota. | 10 MB y 3840 px (la decisión anterior). |
| Captura suelta hasta guardar, con `captureIds` en la entrada | La subida empieza al elegir la imagen (RF-4b) y cancelar no la une a la entrada (RF-5). | Subir al guardar (sin animación por hueco; guardar tardaría). |
| `captureIds` como lista completa y opcional | Un único significado al guardar; sin ella no cambia nada. | Operaciones sueltas de añadir y quitar al guardar. |
| `DELETE /entries/:id/captures/:captureId` aparte | Quitar una captura guardada se guarda al momento y solo eso (RF-4). | Guardar la entrada entera (podría fallar por otro campo). |
| `publicId` guardado en la entrada; URLs calculadas al responder | Una consulta para listar entradas; tamaños cambiables sin migrar. | Guardar las URLs (habría que migrar al cambiar tamaños) o buscar las capturas en otra consulta. |
| Limpieza en la API cada hora, con 24 h de margen para lo suelto | Cumple RF-17 sin otro servicio; 24 h cubren una sesión de escritura larga. | Tarea programada externa (no hay despliegue); borrar lo suelto al momento (rompería un borrador abierto). |
| Códigos `image_too_large`, `unsupported_image` y `storage_unavailable` | La web dice exactamente qué pasó (RF-9). | `invalid` con detalles (el mensaje dependería de leer `details`). |
| `ImageViewer` compartido con la ficha | Segundo uso real (constitución §1.5); mismo comportamiento que pidió el usuario. | Un visor nuevo para el libro. |

## 5. Dependencias nuevas

Ninguna. La API usa `fetch`, `FormData`, `Blob`, `AbortSignal.timeout` y `node:crypto` de Node 22, y `express.raw` de Express. La web usa `createImageBitmap`, `canvas` y `lucide-react` (ya instalado).

## 6. Impacto en documentos base

Se actualizan **en el primer bloque de tareas**, antes del código:

- **ADR-006 (nuevo):** capturas en Cloudinary como recursos `authenticated` con URLs firmadas que no caducan; subida a través de la API; metadatos quitados por la API; capturas sueltas y limpieza; puerto con almacenamiento falso para los tests; lo que costaría pasar a S3 (otro adaptador).
- **`data-model.md`:** `EntryCapture`, `JournalEntry.captures` (sustituye a `images`), `captureIds` en la entrada, la entidad interna `Capture` y sus reglas (máximo 3, suelta hasta guardar, limpieza a las 24 h y tras la purga de la entrada; deshacer devuelve las capturas).
- **`architecture.md`:** §3 decisión 13 (capturas), §4 la 013 descrita, §5 sin dependencias nuevas, §6 #10 decidido.
- **PRD:** §5.1 (las capturas ya se suben: hasta 3, se ven en grande) y §7 (la 013 hecha al cerrar).
- **`CLAUDE.md`:** variables `CLOUDINARY_*`, el puerto, el almacenamiento falso en los tests, la limpieza, los códigos nuevos, `captureProbe.ts` y las piezas nuevas de la web.
- **`README` y `.env.example`:** cómo crear la cuenta y dónde están las claves (sin valores).

## 7. Estrategia de verificación

Automática en cada bloque: `typecheck`, `lint`, `test`, `build` y `prettier --check`.

| Criterios | Cómo se verifican |
| --- | --- |
| 1, 2, 5 | Tests de `EditCaptures`: 3 huecos en una entrada nueva, botón "Añadir captura N" con su `input`, estado de subida (`aria-busy`, anuncio) y captura colocada; al editar, capturas con "Quitar" y huecos libres. El "+" con ratón, foco y táctil: checklist manual. |
| 3 | Test de vista (sin hueco con 3) y tests de esquema y de ruta (`captureIds` de 4 → `invalid`). |
| 4 | Tests de `EntryFirstPage` y `CaptureCarousel` con 1, 2 y 3 capturas (sin marcos vacíos, indicador "1 de 2", sin flechas con una). El tamaño y el centrado: revisión visual del usuario. |
| 6 | Tests de `useBookEditing` y de vista: la `x` abre la confirmación; con una captura guardada llama a `removeCapture`, no guarda el resto y sigue quitada tras cancelar; si falla, aviso y sigue; con una sin guardar no llama al servicio; cancelar el diálogo no cambia nada. Tests de servicio y de ruta de `DELETE /entries/:id/captures/:captureId`. |
| 7 | Tests de `useBookEditing`: añadir una captura hace `dirty`; subir también; cancelar la descarta; "Guardar" en espera mientras sube. |
| 8 | Tests de `ImageViewer` (flechas, vuelta, Escape, foco de vuelta) y de `JournalBook` (con el visor abierto, `ArrowRight` no pasa la página). |
| 9, 10 | Tests de `lib/captureFile`, de `useCaptureUploads` (cada error con su texto, el borrador intacto) y de `imageFile` y la ruta (un PNG renombrado como JPEG se acepta por su contenido; un texto con `Content-Type: image/jpeg` → `unsupported_image`; 4 MB + 1 → `image_too_large`; 26 MP → `image_too_large`). La reducción real con una imagen 8K: checklist manual. |
| 11 | Tests de ruta con dos jugadores: subir y usar la captura de otro (`invalid`), quitar de una entrada ajena (`not_found`), y ninguna respuesta con `publicId`. |
| 12 | Test de `signedUrl` con el ejemplo oficial; checklist manual: la URL sin firma o con un carácter cambiado responde `401`. |
| 13 | Tests de `stripMetadata` (Exif con GPS que desaparece, orientación que se conserva, PNG y WebP). Checklist manual: una foto con ubicación, descargada de la URL firmada, sin Exif. |
| 14 | Tests de servicio y de ruta: eliminar la entrada y restaurarla devuelve sus capturas; eliminar el juego, igual. |
| 15 | Tests de `cleanUpCaptures` con el almacenamiento falso y fechas fijas: suelta de 25 h borrada, de 1 h no; la de una entrada purgada, borrada; Cloudinary caído, se queda para la próxima. |
| 16 | Checklist manual con la cuenta de demostración. |
| 17 | Comandos finales; búsqueda de `CLOUDINARY_API_SECRET` y del valor del secreto en `apps/web/dist` y en el repositorio. |
| Contrato | Test de contrato: subir con los servicios HTTP de la web (`Blob`), guardar con `captureIds`, leer, quitar y los códigos de error, contra la API con el almacenamiento falso. |
| Cuenta real | Tarea `captureProbe.ts` (§2) y checklist: subir JPEG, PNG y WebP; una de 8K se reduce; ver, quitar; transformaciones estrictas activadas; URL sin firma `401`. |
| Visual | El usuario revisa: huecos y "+", la `x` girada, la animación, 1 o 2 capturas (tamaño, RF-10), la entrada sin capturas (RF-11) y la fila de edición en 360 px. |

## 8. Riesgos

| Riesgo | Mitigación |
| --- | --- |
| `authenticated` no está en el plan gratuito o se pide distinto por REST | Primera tarea con la cuenta real (`captureProbe.ts`) antes de construir el adaptador; si no está, se consulta al usuario (alternativa `private`, §2). |
| Un error al quitar metadatos rompe una imagen | Tests por formato; se quitan solo segmentos conocidos; la imagen resultante se vuelve a leer con `imageSize` antes de subir; prueba manual con capturas reales de Steam, PS5, Switch y una foto de móvil. |
| Fotos de móvil giradas tras quitar el Exif | Se conserva la orientación (Exif mínimo); test con orientación 6. |
| La reducción en el navegador agota la memoria con imágenes enormes | Límite de 50 MB al elegir; `createImageBitmap` en vez de `<img>`; prueba manual en un móvil. |
| Gastar la cuota gratuita (25 créditos) | Dos versiones por captura, tamaños fijos firmados (nadie puede pedir otras), transformaciones estrictas, límite de subidas por jugador y limpieza de lo suelto. |
| Capturas huérfanas en Cloudinary si la base y Cloudinary no coinciden | Primero se crea el documento solo tras subir con éxito; borrar intenta Cloudinary y, si falla, la limpieza reintenta; `remove` acepta "no existe". |
| Un borrador abierto más de 24 h pierde sus capturas sueltas | Al guardar, `invalid` con los ids; la web los quita y lo dice (§3.3). |
| Cambiar `images` por `captures` rompe muchos tests de la web | Un bloque propio (contratos + mock + adaptaciones) antes de las vistas nuevas, como en la 012. |
| La fila de 3 huecos queda pequeña en 360 px al editar | Revisión visual; si hace falta, se apilan en una tarea aparte. |
| Cloudinary caído | `storage_unavailable` 503 solo en subir; leer entradas no llama a Cloudinary (las URLs se firman en la API) y se puede guardar sin capturas nuevas. |
