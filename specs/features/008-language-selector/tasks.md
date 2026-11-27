# 008 — Selector de idioma · Tasks

- **Estado:** Implementadas

Leyenda: `[ ]` pendiente · `[x]` completada **y verificada**. Las tareas con verificación _manual_ o _revisión visual_ las confirma el usuario. No empezar sin aprobación de spec, plan y tareas.

Los bloques siguen el orden del plan, de abajo arriba:

- **A**: contratos.
- **B–C**: almacenamiento del mock y servicio.
- **D**: i18n y lógica pura.
- **E**: proveedor, gate y hooks.
- **F**: el Perfil.
- **G**: los textos en inglés.
- **H**: verificación.

Cada bloque deja `typecheck`, `lint` y `test` en verde antes de pasar al siguiente. Sin dependencias nuevas.

## Bloque A — Contratos

- [x] A1. Crear `packages/contracts/src/locale.ts` con `LOCALES = ['es', 'en'] as const`, `Locale` e `isLocale`, y exportarlo desde `index.ts`. _Verif.: `npm run typecheck`; test de `isLocale` (`'es'`, `'en'` sí; `'fr'`, `'EN'`, `undefined`, `3` no)._
- [x] A2. En `packages/contracts/src/user.ts`, añadir `UserPreferences { locale?: Locale }` y `User.preferences` (obligatorio). `MOCK_USER` gana `preferences: {}`. Ajustar los tests o datos que construyen un `User`. _Verif.: `npm run typecheck`; `npm test`._

## Bloque B — Almacenamiento del mock

- [x] B1. En `services/mock/store.ts`, añadir `PREFERENCES_KEY = 'game-journal:v1:preferences'`, `preferences()` y `setPreferences()`. Se lee al crear el store: un JSON ilegible, un objeto con otra forma o un `locale` desconocido cuentan como `{}`. Si el almacenamiento falla, la preferencia sigue en memoria. _Verif.: `store.test.ts`: se guarda y se relee entre dos stores con el mismo almacenamiento falso; `'fr'` y JSON roto → `{}`; con un almacenamiento que lanza, `setPreferences` funciona en memoria._
- [x] B2. `reset()` no toca la clave de preferencias ni la preferencia en memoria, y la instantánea `game-journal:v1` no cambia de forma. _Verif.: `store.test.ts`: tras `reset()` la preferencia sigue y la clave sigue guardada; una instantánea anterior se sigue leyendo entera._

## Bloque C — Servicio

- [x] C1. En `services/types.ts`, añadir `UserService.updatePreferences(changes: UserPreferences): Promise<User>` (documentando el error `invalid`). _Verif.: `typecheck` (falla hasta C2; se cierra junto con C2)._
- [x] C2. En `services/mock/index.ts`, `getCurrentUser` devuelve `{ ...MOCK_USER, preferences: store.preferences() }` y `updatePreferences` valida con `isLocale` (si no, `ServiceError('invalid')`), fusiona, guarda y devuelve el usuario (copia). _Verif.: `services.users.test.ts` con `createMockServices()`: sin preferencia → `{}`; guardar `en` y leerlo; `'fr'` → `invalid`; persiste entre dos `createMockServices` con el mismo almacenamiento falso; `sandbox.resetSampleData` la conserva; lo devuelto es una copia._

## Bloque D — i18n y lógica pura (`lib/`)

- [x] D1. Exportar `type Translations = typeof es` y crear `lib/i18n/en.ts` (`export const en: Translations`), de momento con los textos en español copiados como marcador, para que compile. _Verif.: `typecheck` (quitar o añadir una clave en `en.ts` lo rompe; comprobado a mano y revertido)._
- [x] D2. En `lib/i18n/index.ts`: `dictionaries`, `getLocale()` / `setActiveLocale()` (`es` por defecto), `translate(locale, key, params)`, `t` sobre el idioma activo, `LOCALE_NAMES` y `LOCALE_TAGS`. _Verif.: `i18n.test.ts`: `translate` en `es` y en `en`; `t` sigue el idioma activo; los tests actuales siguen pasando._
- [x] D3. Test de paridad entre diccionarios: mismas claves (recorrido recursivo), ningún texto vacío y los mismos marcadores `{nombre}` en cada pareja. _Verif.: `i18n.test.ts` (falla si se rompe una clave o un marcador en `en.ts`)._
- [x] D4. Crear `lib/i18n/detectLocale.ts` (`detectLocale(languages)`) y una función que lea `navigator.languages`, o `[navigator.language]` si está vacío. _Verif.: `detectLocale.test.ts`: `es-MX` → `es`; `EN-gb` → `en`; `['fr', 'es']` → `es`; `['fr']` → `en`; `[]` → `en`._
- [x] D5. `lib/format.ts`: formateadores `Intl` por idioma (caché) sobre el idioma activo, sin cambiar las firmas. _Verif.: `format.test.ts`: fechas y números en `es` y en `en`, comparados con un `Intl` creado en el test con `LOCALE_TAGS`; las duraciones usan los textos del idioma activo._
- [x] D6. `lib/collectionView.ts` (`applyCollectionQuery(…, locale)`, `Intl.Collator` por idioma) y `lib/gameSearch.ts` (`localeCompare` con `LOCALE_TAGS[locale]`) reciben el idioma como parámetro; actualizar quien los llama. _Verif.: `collectionView.test.ts` y `gameSearch.test.ts` pasan con `es` y con `en`; `typecheck`._

## Bloque E — Proveedor, gate y hooks

- [x] E1. Crear `app/LocaleProvider.tsx` (contexto `{ locale, setLocale }`, sincroniza `setActiveLocale` antes de pintar los hijos y `document.documentElement.lang` en un efecto) y `hooks/useLocale.ts` (lanza fuera del proveedor). `useT()` lee el idioma del contexto (o el del módulo si no hay proveedor) y devuelve una función ligada a él. _Verif.: `LocaleProvider.test.tsx`: `lang` del documento; un componente con `useT` cambia de texto al cambiar el idioma; `useLocale` fuera del proveedor lanza._
- [x] E2. `setLocale` optimista: cambia al momento, llama a `services.users.updatePreferences`; si falla, vuelve al idioma anterior y rechaza; con dos cambios seguidos gana el último. _Verif.: `LocaleProvider.test.tsx` con `vi.spyOn(services.users, 'updatePreferences')`: éxito; fallo → idioma anterior y promesa rechazada; dos cambios con respuestas en desorden → queda el último._
- [x] E3. Crear `app/LocaleGate.tsx` (carga el usuario; `LoadingState` en el idioma detectado mientras tanto; luego `LocaleProvider` con la preferencia guardada o la detectada; con error, la detectada) y usarlo en `app/App.tsx` alrededor de `RouterProvider`. _Verif.: `LocaleGate.test.tsx` con `navigator.languages` simulado: muestra "Cargando…"/"Loading…" y no los hijos hasta cargar; usa la guardada aunque el navegador diga otra cosa; sin preferencia usa la detectada (`es-ES` → es, `en-US` → en, `fr` → en); con error usa la detectada; no llama a `updatePreferences` al arrancar._
- [x] E4. Los helpers de tests (`test/render.tsx`, `test/renderRoutes.tsx`) envuelven en `<LocaleProvider initialLocale="es">`; `useCollectionView` y la búsqueda de juegos pasan `useLocale().locale` a la lógica pura. _Verif.: `npm test` completo en verde, sin cambiar los textos esperados de los tests existentes._
- [x] E5. Revisar los `useMemo`, `useCallback` y componentes memorizados que muestran textos de `t` o formatos, e incluir el idioma en sus dependencias donde haga falta. _Verif.: `grep` de `useMemo`/`memo(` y revisión; cubierto por el test de app completa (F3)._

## Bloque F — Perfil

- [x] F1. `ChipOption` gana `lang?`, que se pone en la etiqueta del chip. _Verif.: `ChipGroup.test.tsx`: la etiqueta lleva `lang` cuando se indica y no lo lleva si no._
- [x] F2. Textos `profile.language.{title,legend,changed,error}` en `es.ts` (y su marcador en `en.ts`) y `features/profile/LanguageSection.tsx` dentro de `ProfilePage`, entre las estadísticas y los datos de ejemplo: `h2`, `ChipGroup` con "Español" y "English" (cada uno con su `lang`), región `aria-live="polite"` siempre montada que anuncia el cambio en el idioma nuevo, y `role="alert"` si falla. _Verif.: `ProfilePage.test.tsx`: dos opciones con `lang`, la activa marcada; elegir "English" cambia los textos de la página y anuncia el cambio; el foco sigue en el radio; un fallo vuelve a "Español" y muestra el aviso; restaurar los datos de ejemplo no cambia el idioma._
- [x] F3. Test de app completa (rutas en memoria con `LocaleProvider`): cambiar a inglés en el perfil y navegar a Inicio, Diario (abierto en una entrada) y Colección con filtros en la URL; los textos, el `lang` del documento y el título de la pestaña están en inglés y la consulta de la Colección se conserva. _Verif.: `language.test.tsx`._
- [x] F4. Ninguna otra vista tiene selector de idioma. _Verif.: test en `language.test.tsx` (solo el Perfil tiene el grupo "Idioma") y revisión._

## Bloque G — Textos en inglés

- [x] G1. Redactar todos los textos de `en.ts` en inglés natural y con el tono cozy, con las mismas parejas singular/plural (`count` / `countOne`) y los mismos marcadores; "Game Journal" sin cambiar. _Verif.: test de paridad (D3); `npm test`; revisión del diff._
- [x] G2. Revisión de los textos en inglés por el usuario y aplicar sus cambios. _Verif.: manual (usuario)._
- [x] G3. Revisión visual con la app en inglés, a 360 px y en escritorio: botones, chips, cintas del libro (12 caracteres), barra inferior móvil, diálogos y avisos caben sin romper el diseño; recortar textos en inglés si hace falta. _Verif.: revisión visual (usuario)._

## Bloque H — Verificación

- [x] H1. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y `npx prettier --check .` en verde. _Verif.: comandos._
- [x] H2. Recorrido de los criterios de aceptación con la tabla de cobertura. _Verif.: revisión de la tabla y de los tests citados._
- [x] H3. Búsquedas de control: solo `services/mock/store.ts` toca `localStorage`; ningún componente importa `services/mock`; ningún texto de interfaz fuera de `lib/i18n`; ningún locale fijo (`'es-ES'`, `'es'`) fuera de `lib/i18n`; sin dependencias nuevas (`package.json`, `package-lock.json`). _Verif.: `grep` y revisión del diff._
- [x] H4. Checklist de accesibilidad: el grupo "Idioma" se usa con teclado (un solo tabulador, flechas); el lector anuncia el grupo, la opción activa y el cambio; "English" se pronuncia en inglés (`lang`); `<html lang>` cambia; foco visible; contraste AA. _Verif.: manual (usuario)._
- [x] H5. Arranque real: sin preferencia guardada, con el navegador en español y en inglés (y en otro idioma → inglés); con preferencia guardada, no se ven las vistas en el idioma del navegador antes de cambiar; tras recargar se mantiene el elegido; "Restaurar datos de ejemplo" no lo cambia. _Verif.: manual (usuario)._
- [x] H6. Documentación: revisar que `data-model.md`, `architecture.md`, ADR-002 y `prd.md` coincidan con lo implementado; proponer al usuario los cambios de `CLAUDE.md` (feature 008 implementada; `en.ts`, idioma activo, `LocaleGate`, `LocaleProvider`, `useLocale`; preferencia en `game-journal:v1:preferences`; `UserService.updatePreferences`; los tests arrancan en español); marcar spec, plan y tareas con su estado final (con `/sdd-verify`). _Verif.: revisión de los documentos y aprobación del usuario para `CLAUDE.md`._

## Cobertura de los criterios de aceptación

| Criterio                                                   | Tareas         |
| ---------------------------------------------------------- | -------------- |
| 1 Sección de idioma en el perfil, activo marcado; solo ahí | F2, F4         |
| 2 Todo en inglés sin recargar                              | E1, F3, G1     |
| 3 No se pierde estado al cambiar                           | E1, F3         |
| 4 Se mantiene tras recargar                                | B1, C2, H5     |
| 5 Idioma inicial según el navegador                        | D4, E3, H5     |
| 6 No se guarda nada al arrancar                            | E3             |
| 7 Sin parpadeo con preferencia guardada                    | E3, H5         |
| 8 Si la preferencia no carga, idioma del navegador         | E3             |
| 9 `<html lang>`                                            | E1, F3, H4     |
| 10 Fechas y números según el idioma                        | D5, D6         |
| 11 Mismas claves en `en.ts` y `es.ts`                      | D1, D3         |
| 12 Restaurar datos de ejemplo conserva el idioma           | B2, C2, F2, H5 |
| 13 Fallo al guardar → idioma anterior y aviso              | E2, F2         |
| 14 Sin almacenamiento, funciona en la sesión               | B1             |
| 15 Sin textos fijos ni `localStorage` en componentes       | H3             |
| 16 Comandos en verde                                       | H1             |
| 17 Checklist visual y revisión de textos                   | G2, G3         |
