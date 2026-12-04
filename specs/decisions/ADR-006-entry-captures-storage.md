# ADR-006 — Capturas de las entradas en Cloudinary

- **Estado:** Aprobada (junto con la spec 013)
- **Fecha:** 2026-12-03
- **Resuelve:** `architecture.md` §6 #10 (almacenamiento de imágenes)

## Contexto

El PRD pide guardar capturas e imágenes de cada experiencia (objetivo 3). El libro del diario ya tiene 3 marcos por entrada, pero no se podía subir nada. Es un diario personal: las capturas solo deben verse desde la cuenta de su dueño, y una foto de móvil lleva datos como la ubicación. Aún no hay despliegue, así que no conviene depender del disco de un servidor concreto.

## Decisión

1. **Almacenamiento: Cloudinary** (plan gratuito), con recursos `authenticated`: el original y sus versiones solo se entregan con una URL firmada. `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET` viven solo en `apps/api/.env`.
2. **URLs firmadas que no caducan.** La API las calcula al responder (SHA-1, 8 caracteres en base64 *URL-safe*) y no las guarda. Quien tenga una URL puede abrirla; no se puede adivinar ni alterar. Las URLs que caducan (token o cookie) son del plan Advanced y quedan fuera.
3. **La subida pasa por la API.** El navegador nunca habla con Cloudinary. La API comprueba el contenido real del archivo (JPEG, PNG o WebP), el peso (4 MB) y los píxeles (25 MP), y **quita los metadatos sin volver a comprimir** antes de guardarlo (conserva la orientación y los datos de color; un PNG animado queda como imagen fija). La documentación de Cloudinary no garantiza qué hace con ellos.
4. **La web reduce lo que pasa del límite** (a 2560 px de lado, lo más grande que muestra el visor, en JPEG 0,9); lo demás se sube tal cual. El límite de 4 MB es propio, más bajo que los 10 MB del plan gratuito, para gastar menos cuota.
5. **Puerto y adaptador.** La API conoce una interfaz `CaptureStorage` (guardar, borrar, dar URLs). Hay un adaptador de Cloudinary (`fetch` y `node:crypto`, sin SDK) y un almacenamiento falso para los tests, que nunca usan la red.
6. **Captura suelta hasta guardar.** Se sube al elegir la imagen y queda sin entrada; guardar la entrada la une (`captureIds`). Quitar una captura ya guardada tiene su propia operación y se aplica al momento.
7. **Limpieza en la API** al arrancar y cada hora: se borran las sueltas de más de 24 horas y las de entradas que ya no existen (purgadas a los 7 días). Eliminar y deshacer una entrada conserva sus capturas.

## Alternativas descartadas

- **AWS S3:** más barato al crecer y con URLs que caducan, pero obliga a configurar permisos y CDN, a generar miniaturas aparte, y su plan gratuito para cuentas nuevas caduca. Se puede pasar a él escribiendo otro adaptador.
- **Disco del servidor:** no sobrevive a los despliegues de muchos hostings.
- **MongoDB (GridFS):** hace crecer la base (Atlas M0 tiene 512 MB) y la API serviría cada imagen.
- **Supabase o Firebase Storage:** traen una plataforma entera para solo guardar archivos.
- **Subida directa del navegador a Cloudinary:** la API no podría comprobar ni limpiar el archivo antes de guardarlo.

## Consecuencias

- Tres variables de entorno obligatorias más; sin ellas la API no arranca.
- Códigos de error nuevos: `image_too_large` (413), `unsupported_image` (415) y `storage_unavailable` (503).
- `JournalEntry.images` pasa a `captures`; entidad interna nueva `Capture`.
- Sin dependencias nuevas.
- Cuota del plan gratuito (25 créditos al mes entre almacenamiento, tráfico y transformaciones): se sirven solo dos tamaños, firmados, y la consola de Cloudinary tiene las transformaciones estrictas activadas.
- Cambiar de proveedor: otro adaptador de `CaptureStorage` y migrar los archivos (los documentos guardan su `publicId`).
