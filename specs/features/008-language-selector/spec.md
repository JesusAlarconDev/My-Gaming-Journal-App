# 008 — Selector de idioma · Spec

- **Estado:** Implementada
- **Fase:** 2 — Core Journal Experience

## 1. Objetivo

Permitir que el jugador elija el idioma de la interfaz (español o inglés) desde su perfil, y que la app cambie de idioma al momento y lo recuerde como una preferencia del usuario. Sin elección, la app sigue el idioma del navegador.

## 2. Contexto

El PRD confirma que la interfaz estará en español e inglés, y que el selector llegaría en una feature posterior (PRD §0 y §6, `architecture.md` §6 n.º 2, spec 001 §5). Desde la 001 todos los textos viven en `lib/i18n/es.ts` y se usan con `useT()` / `t(clave, params)`; `useT()` ya está pensado para volverse reactivo cuando exista el selector. Hoy hay cosas fijadas en español fuera de `es.ts`:

- `<html lang="es">` en `apps/web/index.html`.
- Formatos con locale fijo: `Intl.DateTimeFormat('es-ES')` y `Intl.NumberFormat('es-ES')` en `lib/format.ts`, `Intl.Collator('es')` en `lib/collectionView.ts`, `localeCompare(…, 'es')` en `lib/gameSearch.ts`.
- `t` se exporta también como función suelta (no solo a través del hook) y se usa fuera de componentes.
- Los datos mock (descripciones, géneros de los juegos, reseñas de ejemplo) están escritos en español.

`User` (en `packages/contracts`) no tiene `preferences`, aunque `data-model.md` lo reserva "por definir en la spec de Profile". `UserService` solo tiene `getCurrentUser()`. No hay backend (ADR-001); lo que el usuario guarda vive en `localStorage` a través de `services/mock/store.ts` (ADR-002).

## 3. User stories

- Como jugador que prefiere el inglés, quiero cambiar el idioma desde mi perfil para usar toda la app en inglés.
- Como jugador, quiero que la app me hable en el idioma de mi navegador la primera vez, sin tener que buscar el ajuste.
- Como jugador, quiero que el cambio se vea al momento, sin recargar ni perder lo que estaba haciendo.
- Como jugador, quiero que la app recuerde el idioma que elegí cuando vuelva.
- Como usuario de lector de pantalla, quiero que el lector pronuncie el contenido en el idioma correcto.

## 4. Requisitos funcionales

**RF-1 Idiomas disponibles.** Español (`es`) e inglés (`en`). Un archivo `lib/i18n/en.ts` con **las mismas claves** que `es.ts`; que falte una clave en inglés es un error de compilación, no un texto vacío. El tipo de los idiomas (`Locale = 'es' | 'en'`) vive en `packages/contracts`, porque forma parte de la preferencia del usuario.

**RF-2 Selector solo en el perfil.** `/profile` gana una sección "Idioma" con un control que muestra los idiomas disponibles, cada uno con su nombre **en su propio idioma** ("Español", "English"), y marca el activo. El control se usa con teclado y lector de pantalla (Suposición: `ChipGroup`, radios nativos, como los filtros de la Colección; se fija en el plan). No hay selector en ninguna otra vista.

**RF-3 Cambio inmediato.** Al elegir un idioma, todos los textos visibles cambian sin recargar la página, sin cambiar de ruta y sin perder estado (borradores del libro, filtros de la Colección, posición en el libro).

**RF-4 Preferencia del usuario.** El idioma elegido es una preferencia del usuario: `User` gana `preferences` con `locale?: Locale` (ausente = el usuario no ha elegido). Se lee y se guarda a través de `UserService` (p. ej. `updatePreferences`; el nombre exacto se fija en el plan), de modo que con backend sea una llamada a la API sin tocar vistas. Los componentes no tocan `localStorage`; en el mock, solo `services/mock/store.ts`.

**RF-5 Idioma inicial según el navegador.** Si el usuario no ha elegido idioma, se usa el del navegador: se recorre `navigator.languages` (o `navigator.language`) en orden y se toma el primero que empiece por `es` o `en`; si ninguno coincide, **inglés**. Mientras el usuario no elija, la app sigue al navegador en cada visita (no se guarda nada por el hecho de detectarlo).

**RF-6 Arranque sin parpadeo.** Al arrancar, la app espera a la preferencia del usuario antes de pintar las vistas: mientras tanto muestra un "Cargando…" en el idioma detectado del navegador. Si la preferencia no se puede cargar, sigue con el idioma del navegador (no bloquea la app).

**RF-7 Idioma del documento.** El atributo `lang` de `<html>` refleja el idioma activo, y el título del documento (`useDocumentTitle`) se actualiza al cambiar.

**RF-8 Formatos según el idioma.** Fechas, números y duraciones (`lib/format.ts`) y el orden alfabético y la búsqueda (`collectionView`, `gameSearch`) usan el locale del idioma activo.

**RF-9 Anuncio del cambio.** Tras cambiar de idioma, un mensaje discreto (`aria-live="polite"`) lo confirma, ya en el idioma nuevo. Si no se puede guardar, la interfaz vuelve al idioma anterior y se avisa del fallo.

**RF-10 Restaurar datos de ejemplo.** `resetSampleData` **conserva** el idioma elegido: es una preferencia, no un dato de ejemplo.

## 5. Requisitos no funcionales

- **Accesibilidad:** control nativo y etiquetado; cada nombre de idioma lleva su propio `lang` (`<span lang="en">English</span>`); el foco no se pierde al cambiar; contraste AA.
- **Mantenibilidad:** las claves se siguen comprobando en compilación para los dos idiomas; añadir un tercer idioma no debería obligar a tocar componentes.
- **Rendimiento:** sin dependencias nuevas de i18n (se amplía el sistema propio; Suposición, se justifica en el plan si cambia). Cambiar de idioma no vuelve a pedir los datos del diario ni de la Colección.
- **Textos en inglés:** los redacta Claude, naturales y coherentes con el tono cozy (no traducción literal); el usuario los revisa.

## 6. Criterios de aceptación

1. `/profile` muestra la sección de idioma con "Español" y "English", y el idioma activo marcado; ninguna otra vista tiene selector.
2. Al elegir "English", la navegación, el header, las vistas, el libro, los diálogos y los avisos aparecen en inglés sin recargar.
3. Al cambiar de idioma con filtros en la Colección o con el libro abierto en una entrada, no se pierde nada.
4. Tras recargar, la app sigue en el idioma elegido.
5. Sin elección guardada: con el navegador en `es-*` arranca en español, en `en-*` en inglés, y en cualquier otro idioma (p. ej. `fr`) en inglés. Se toma el primer idioma compatible de `navigator.languages`.
6. Sin elección guardada, no se guarda ninguna preferencia al arrancar.
7. Con una preferencia guardada distinta del idioma del navegador, la app no muestra las vistas en el idioma del navegador antes de cambiar (solo el "Cargando…").
8. Si la preferencia no carga, la app funciona en el idioma del navegador.
9. `<html lang>` vale `es` o `en` según el idioma activo.
10. Las fechas y números se muestran con el formato del idioma activo.
11. `en.ts` tiene exactamente las mismas claves que `es.ts` (comprobado en compilación y con un test).
12. Restaurar los datos de ejemplo no cambia el idioma elegido.
13. Si guardar la preferencia falla, la interfaz vuelve al idioma anterior y lo avisa.
14. Si el almacenamiento no está disponible, el selector sigue funcionando durante la sesión.
15. Ningún componente escribe texto visible directamente ni toca `localStorage`.
16. `build`, `lint`, `typecheck`, `test` y `prettier --check` pasan.
17. Checklist visual (la verifica el usuario): los textos en inglés caben en botones, cintas del libro, chips y la barra inferior móvil en 360 px y en escritorio; la revisión de los textos en inglés la hace el usuario.

## 7. Casos límite

- Valor guardado desconocido o corrupto (p. ej. `fr`) → se ignora y se trata como "sin elección" (idioma del navegador).
- `navigator.languages` vacío o no disponible → `navigator.language`; si tampoco, inglés.
- Variantes regionales (`es-MX`, `en-GB`) → cuentan como `es` / `en`; las mayúsculas no importan.
- Textos en inglés más largos o más cortos → no rompen el layout (botones, chips, `bookmarkLabel` a 12 caracteres, barra inferior).
- Cambio de idioma con un `ConfirmDialog` o un `UndoNotice` visible → siguen funcionando; el texto puede cambiar.
- Marcadores `{nombre}` y plurales: las frases con números ("1 juego" / "3 juegos") deben ser correctas en los dos idiomas.
- Los datos mock (descripciones, géneros, reseñas de ejemplo) se quedan en español aunque la interfaz esté en inglés (Decisión 4).
- Dos cambios de idioma seguidos antes de que el primero termine de guardarse → gana el último.
- `Intl` con locale `en` en happy-dom/Node → los tests no deben depender de formatos que cambien según la versión de ICU (Suposición; se concreta en el plan).

## 8. Dependencias

- Features 001–007 implementadas (sistema `lib/i18n`, Perfil, `ChipGroup`, store del mock, `SandboxService`).
- ADR-001 y ADR-002.
- Documentos a actualizar al aprobar la spec (cambian el modelo de datos):
  - `data-model.md`: `User.preferences` deja de estar "por definir" y pasa a `{ locale?: Locale }`.
  - ADR-002 / `architecture.md` §3: el mock guarda también la preferencia del usuario, que `resetSampleData` conserva (si va en la instantánea, como campo opcional sin subir la versión; se concreta en el plan).
  - PRD §0 / §6 y `architecture.md` §6 n.º 2: el selector de idioma llega en la 008, en el perfil, con el idioma del navegador como valor inicial.

## 9. Fuera de alcance

- Idiomas distintos de español e inglés.
- Selector de idioma fuera del perfil (header, sidebar, Dashboard, primer uso, 404).
- Traducir los datos mock (descripciones y géneros de los juegos, reseñas de ejemplo) y el contenido que escribe el usuario.
- Traducir el nombre de la app y los textos de marca ("Game Journal"), que son iguales en los dos idiomas.
- Traducción automática o por IA.
- URLs por idioma (`/en/...`) y SEO.
- Idiomas de derecha a izquierda.
- Otras preferencias del perfil (tema, modo oscuro, edición del nombre o del avatar).
- Backend, autenticación y sincronizar la preferencia entre dispositivos.

## 10. Decisiones

1. **Ubicación del selector:** solo en el perfil. Es donde viven las preferencias; se descartan header, sidebar, Dashboard/primer uso y 404.
2. **Idioma inicial:** el del navegador, entre español e inglés; si el navegador no está en ninguno de los dos, inglés (lo entiende más gente cuyo idioma no está disponible).
3. **Dónde se guarda:** como preferencia del usuario (`User.preferences.locale`) a través de `UserService`, lo más parecido al backend futuro.
4. **Datos mock:** se quedan en español. Son datos, y con el proveedor externo vendrán en su propio idioma.
5. **Textos en inglés:** los redacta Claude y los revisa el usuario.
6. **Marca:** "Game Journal" y los textos de marca son iguales en los dos idiomas.
7. **Restaurar datos de ejemplo:** conserva el idioma; es una preferencia, no un dato de ejemplo.
8. **Arranque:** se espera a la preferencia antes de pintar las vistas ("Cargando…" en el idioma del navegador), para que no se vea un cambio de idioma al cargar.

## 11. Preguntas abiertas

Ninguna.
