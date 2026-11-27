# 008 — Selector de idioma · Plan

- **Estado:** Implementado

## 1. Enfoque

Ampliar el sistema propio de `lib/i18n` para que tenga un **idioma activo** y avise a React cuando cambia, sin dependencias nuevas. Orden de construcción, de abajo arriba y verificable paso a paso:

1. **Contratos**: `Locale`, `UserPreferences`, `User.preferences`.
2. **Servicio**: `UserService.updatePreferences` y la preferencia guardada en el mock (fuera de la instantánea del diario, para que "Restaurar" la conserve).
3. **i18n**: `en.ts`, idioma activo, detección del navegador y formatos por idioma.
4. **React**: `LocaleProvider` (estado y guardado), `LocaleGate` (espera a la preferencia al arrancar) y `useLocale`.
5. **Locale en la lógica**: orden y búsqueda de la Colección con el idioma activo.
6. **Perfil**: la sección "Idioma".
7. **Textos en inglés** completos y revisión.

## 2. Cambios por área

### 2.1 Contratos (`packages/contracts`)

- Nuevo `src/locale.ts`: `LOCALES = ['es', 'en'] as const`, `type Locale = (typeof LOCALES)[number]` y `isLocale(value: unknown): value is Locale`.
- `src/user.ts`: `interface UserPreferences { locale?: Locale }` y `User.preferences: UserPreferences` (**obligatorio**, puede ir vacío: así quien lea `user.preferences.locale` no tiene que comprobar dos niveles). `MOCK_USER` gana `preferences: {}`.
- Se exportan desde `src/index.ts`.

### 2.2 Servicios (`apps/web/src/services`)

- `types.ts`: `UserService.updatePreferences(changes: UserPreferences): Promise<User>`. Fusiona los cambios con las preferencias actuales y devuelve el usuario completo. Un `locale` desconocido se rechaza con `ServiceError('invalid')`.
- `mock/store.ts`:
  - La preferencia se guarda en **su propia clave**, `game-journal:v1:preferences` (`{ locale?: Locale }`), no dentro de la instantánea `game-journal:v1`. Así `reset()`, que borra la instantánea, la conserva sin código especial, y la instantánea del diario no cambia de formato.
  - `MockStore` gana `preferences(): UserPreferences` y `setPreferences(preferences)`. Al leer, un JSON ilegible o un `locale` desconocido se tratan como "sin preferencia". Si el almacenamiento falla, la preferencia sigue en memoria (como el resto).
  - Sigue siendo el **único** archivo que toca `localStorage`.
- `mock/index.ts`: `getCurrentUser` devuelve `{ ...MOCK_USER, preferences: store.preferences() }`; `updatePreferences` valida con `isLocale`, guarda y devuelve el usuario.

### 2.3 i18n y lógica (`apps/web/src/lib`)

- `lib/i18n/en.ts`: `export const en: Translations = { … }`, con `type Translations = typeof es` (exportado desde `es.ts` o `index.ts`). Que falte una clave, o sobre una, es un error de compilación.
- `lib/i18n/index.ts`:
  - `const dictionaries: Record<Locale, Translations> = { es, en }`.
  - Idioma activo a nivel de módulo: `getLocale()` / `setActiveLocale(locale)`, **`es` por defecto** (es lo que ven los tests que no montan el proveedor).
  - `translate(locale, key, params)` y `t` = `translate(getLocale(), …)`. `t` sigue existiendo para la lógica de `lib/` (`book.ts`, `bookPlace.ts`, `format.ts`) y `useDocumentTitle`.
  - `useT()`: lee el idioma del contexto de `LocaleProvider` (si no lo hay, el activo del módulo) y devuelve una función **ligada a ese idioma**, con identidad nueva al cambiar. Así todo componente que traduce se vuelve a pintar al cambiar el idioma.
  - `LOCALE_NAMES: Record<Locale, string>` = `{ es: 'Español', en: 'English' }`. No se traducen: cada idioma se nombra en sí mismo (RF-2).
  - `LOCALE_TAGS: Record<Locale, string>` = `{ es: 'es-ES', en: 'en-US' }` para `Intl`.
- `lib/i18n/detectLocale.ts`: `detectLocale(languages: readonly string[]): Locale`. Toma el primer idioma cuyo prefijo (sin distinguir mayúsculas) sea `es` o `en`; si no hay, `en`. Es pura; quien la llama le pasa `navigator.languages` o, si está vacío, `[navigator.language]`.
- `lib/format.ts`: los `Intl.DateTimeFormat` / `NumberFormat` se crean **por idioma** (una caché `Map<Locale, …>`) con el idioma activo. La firma de `formatDate`, `formatPlaytime` y `formatDecimal` no cambia.
- `lib/collectionView.ts`: `applyCollectionQuery(…, locale)` usa un `Intl.Collator` por idioma (cacheado). `lib/gameSearch.ts`: `localeCompare(…, LOCALE_TAGS[locale])`. El idioma se pasa **como parámetro** (no se lee del módulo), para que los `useMemo` de los hooks lo tengan como dependencia y vuelvan a ordenar al cambiar.

### 2.4 Hooks y proveedor (`apps/web/src/app`, `hooks`)

- `app/LocaleProvider.tsx`:
  - Props: `initialLocale: Locale`, `children`. Estado `locale`.
  - Antes de pintar los hijos sincroniza el idioma activo del módulo (`setActiveLocale`) para que `t` de `lib/` coincida con el contexto en el mismo render. En un efecto pone `document.documentElement.lang`.
  - Expone por contexto `{ locale, setLocale }`. `setLocale(next)` es **optimista**: cambia al momento, llama a `services.users.updatePreferences({ locale: next })` y, si falla, vuelve al idioma anterior y rechaza la promesa. Con dos cambios seguidos gana el último (un contador de peticiones: la respuesta o el fallo de una petición antigua no deshace la nueva).
- `app/LocaleGate.tsx`: carga el usuario con `useCurrentUser()` y, mientras tanto, muestra `LoadingState` en el idioma detectado del navegador. Con éxito pinta `<LocaleProvider initialLocale={user.preferences.locale ?? detected}>`; con error, `initialLocale={detected}` (RF-6: no bloquea).
- `app/App.tsx`: `<LocaleGate><RouterProvider … /></LocaleGate>`.
- `hooks/useLocale.ts`: devuelve el contexto; fuera de `LocaleProvider` lanza un error claro.
- `useCollectionView` / la búsqueda de juegos: leen `locale` con `useLocale()` y lo pasan a la lógica pura.

### 2.5 Componentes y Perfil

- `components/ui/ChipGroup`: `ChipOption` gana un `lang?` opcional, que se pone en la etiqueta del chip (`<span lang="en">English</span>`).
- `features/profile/LanguageSection.tsx` (nueva, dentro de `ProfilePage`, entre las estadísticas y los datos de ejemplo):
  - `h2` "Idioma" y un `ChipGroup` con `LOCALES` → `{ value, label: LOCALE_NAMES[value], lang: value }`, con el activo marcado.
  - Al elegir, `setLocale`. Una región `aria-live="polite"`, siempre montada, anuncia "La app ahora está en español" / "The app is now in English" (ya en el idioma nuevo). Si falla, un `role="alert"` ("No se pudo guardar el idioma…"), igual que el aviso de restaurar.
  - El foco se queda en el radio que se pulsó: el cambio no desmonta el grupo.

### 2.6 Textos

- Claves nuevas en `es.ts` y `en.ts`: `profile.language.title`, `.legend`, `.changed`, `.error`.
- `en.ts` completo: unos 300 textos, en un inglés natural y con el tono cozy, siguiendo las mismas parejas singular/plural que ya existen (`count` / `countOne`). "Game Journal" no cambia. El usuario los revisa (tarea de checklist).

## 3. Decisiones técnicas

| Decisión | Justificación | Alternativa descartada |
|---|---|---|
| Ampliar `lib/i18n` propio | Ya comprueba las claves al compilar; dos idiomas y unos 300 textos no justifican una librería (constitución §1.6 y §6) | `i18next` / `react-intl`: dependencias y otra forma de escribir las claves |
| Contexto de React + idioma activo a nivel de módulo | El contexto hace que se vuelvan a pintar los componentes; el módulo mantiene `t` para la lógica de `lib/` sin cambiar decenas de firmas | Pasar `t` como parámetro a toda la lógica de `lib/`: un cambio grande sin beneficio para el usuario; volver a montar la app con `key={locale}`: perdería borradores y filtros (RF-3) |
| `LocaleGate` separado de `LocaleProvider` | El gate espera a la preferencia (RF-6); el proveedor es síncrono, así los tests montan `<LocaleProvider initialLocale="es">` sin esperas | Un solo proveedor que carga: todos los tests de vistas tendrían una carga más |
| La preferencia en su propia clave de `localStorage` | "Restaurar datos de ejemplo" la conserva sin excepciones en `reset()`, y la instantánea del diario no cambia | Campo opcional en la instantánea: `reset()` borra la instantánea entera, habría que volver a escribirla solo con la preferencia |
| `User.preferences` obligatorio, `locale` opcional | `locale` ausente = "no ha elegido" (sigue al navegador); el objeto siempre existe | `preferences?` opcional: dos comprobaciones en cada lectura |
| Guardado optimista con vuelta atrás | El cambio se ve al momento (RF-3), como los marcapáginas (007) | Esperar al servicio: 250 ms de interfaz sin responder |
| `en-US` para `Intl` en inglés | Formato de fecha más extendido ("Nov 26, 2026") | `en-GB`: igual de válido; se puede cambiar en una línea |
| El idioma como parámetro en la lógica de la Colección | Los `useMemo` dependen de él y reordenan al cambiar | Leer `getLocale()` dentro: el orden no se actualizaría hasta otro cambio |
| Por defecto, `es` en el módulo | Los tests y las vistas montadas sin proveedor siguen en español, como hoy | Detectar el navegador al cargar el módulo: happy-dom devuelve `en-US` y cambiaría todos los tests |

## 4. Dependencias nuevas

Ninguna. Se usan `Intl` (`DateTimeFormat`, `NumberFormat`, `Collator`) y `navigator.languages` de la plataforma.

## 5. Impacto en documentos base

Ya se actualizaron al aprobar la spec (`data-model.md`, `architecture.md`, `prd.md`, ADR-002). Con este plan se concretan:

- ADR-002 (actualización 008): la preferencia va en su **propia clave** (`game-journal:v1:preferences`), no en la instantánea; la instantánea no cambia.
- `data-model.md`: `UserPreferences` con `locale?: Locale` y `Locale = 'es' | 'en'` en contracts.
- `CLAUDE.md`, sección de arquitectura: el idioma activo (`LocaleGate`, `LocaleProvider`, `useLocale`, `en.ts`) y la regla de tests (por defecto, español). Se actualiza en la verificación.

No hace falta un ADR nuevo: es la feature prevista desde la 001, y no cambia ninguna decisión arquitectónica.

## 6. Estrategia de verificación

Tests automáticos (Vitest + Testing Library, happy-dom):

| Qué | Cubre CA |
|---|---|
| `detectLocale`: `es-MX` → `es`, `EN-gb` → `en`, `['fr', 'es']` → `es`, `['fr']` → `en`, `[]` → `en` | 5, casos límite |
| `en` y `es` tienen las mismas claves (recorrido recursivo) y ningún texto vacío; `translate` en los dos idiomas | 11 |
| `format.ts` en `es` y `en` (fechas y números); el resultado se compara con un `Intl` construido en el propio test, no con una cadena fija dependiente de ICU | 10 |
| `applyCollectionQuery` / búsqueda con `locale` | 10 |
| Store: guarda y lee la preferencia; ignora valores ilegibles o desconocidos; `reset()` la conserva; sin almacenamiento, sigue en memoria | 4, 12, 14, casos límite |
| Servicio: `getCurrentUser` con preferencias; `updatePreferences` válido e inválido (`invalid`) | 4 |
| `LocaleProvider`: cambia `lang` del documento; optimista con vuelta atrás si falla; gana el último cambio | 3, 9, 13, casos límite |
| `LocaleGate`: muestra "Cargando…" y no los hijos hasta tener la preferencia; usa la guardada o la detectada (con `navigator.languages` simulado); si falla, la detectada; no guarda nada al arrancar | 5, 6, 7, 8 |
| Perfil: muestra "Español" y "English" con `lang`, marca el activo, cambia el idioma, anuncia el cambio y avisa del fallo; restaurar los datos de ejemplo no cambia el idioma | 1, 12, 13 |
| App completa (rutas en memoria con `LocaleProvider`): cambiar a inglés en el perfil y navegar a Inicio, Diario (libro abierto) y Colección (con filtros en la URL), que salen en inglés y sin perder la consulta | 2, 3 |
| Ninguna vista tiene selector salvo el perfil; nada fuera de `services/mock/store.ts` usa `localStorage` (grep en la verificación) | 1, 15 |
| `npm run build`, `lint`, `typecheck`, `test`, `npx prettier --check .` | 16 |

Los helpers de tests (`test/render.tsx`, `test/renderRoutes.tsx`) envuelven en `<LocaleProvider initialLocale="es">`, de forma que los tests actuales siguen en español sin cambios.

Checklist manual (la verifica el usuario, CA 17): con el idioma en inglés, en 360 px y en escritorio, que caben los textos en botones, chips, cintas del libro (12 caracteres), barra inferior móvil y diálogos; revisión de los textos en inglés; arrancar con el navegador en inglés y en español sin preferencia guardada.

## 7. Riesgos

- **Componentes que no se vuelven a pintar** al cambiar de idioma (si muestran texto de la lógica de `lib/` desde un `useMemo` o un componente memorizado). Mitigación: el test de app completa recorre las vistas en inglés; revisar los `useMemo` que llaman a `t` e incluir el idioma en sus dependencias.
- **Tests que pasan a inglés sin querer** (happy-dom informa `en-US`). Mitigación: el módulo arranca en `es`, los helpers montan `LocaleProvider` con `es`, y solo los tests del gate simulan `navigator.languages`.
- **Formatos de `Intl` distintos según la versión de ICU**. Mitigación: los tests comparan con `Intl` y no con cadenas fijas.
- **Textos en inglés más largos** que rompen el diseño (chips, barra inferior, cintas). Mitigación: checklist visual en 360 px; recortar los textos en inglés antes que tocar el diseño.
- **Tamaño de la tarea de traducción** (unos 300 textos): fácil de equivocarse en marcadores `{nombre}`. Mitigación: un test comprueba que cada texto en inglés tiene los mismos marcadores que su versión en español.
- **Arranque 250 ms más lento** por esperar la preferencia en el mock. Aceptado en la spec (Decisión 8); con backend se cargará el usuario igualmente.
