# 012 — Game Catalog (IGDB) · Tasks

- **Estado:** Implementadas

Leyenda: `[ ]` pendiente · `[x]` completada **y verificada**. No empezar sin aprobación de spec y plan. "CA n" remite a los criterios de aceptación de la spec (§6).

## Bloque A — Documentos base (plan §6)

- [x] A1. Escribir `specs/decisions/ADR-005-game-catalog-provider.md`: IGDB solo desde la API, búsqueda en vivo, copia en el juego del jugador con actualización a los 7 días, puerto con proveedor falso para los tests, condiciones (no comercial, atribución), alternativas (RAWG, Steam). _Verif.: revisión del usuario._
- [x] A2. `data-model.md`: `Game`, `GameTag`, `GameDetails`, `GameWithDetails`, catálogo frente a colección, regla de unicidad (RF-13), "quitar de mi colección", juegos antiguos leídos tal cual; cerrar los dos puntos de "Pendiente de confirmar". _Verif.: revisión del usuario._
- [x] A3. `architecture.md` (§3 decisión 12, §4, §6 #4, §7) y PRD (§0, §5.2, §5.3, §7, cuenta demo vacía). _Verif.: revisión del usuario._

## Bloque B — Contratos (plan §3.1)

- [x] B1. `text.ts`: `cleanCatalogQuery` (quita `"`, `\`, `;` y caracteres de control, compacta espacios) y `CATALOG_QUERY_MIN` = 2 / `CATALOG_QUERY_MAX` = 100. _Verif.: `text.test.ts`: comillas, punto y coma, barra, tabuladores y saltos de línea, espacios dobles, emojis y acentos se conservan._
- [x] B2. `schemas/game.ts`: `gameTagSchema`, `gameSourceSchema`, `releaseDateSchema`, `storeLinkSchema` (`StoreKind`), `catalogRefSchema`, `gameDetailsSchema`, nuevo `gameSchema` (sin `developer`/`description`, con `source`, `igdbId?`, `genres: GameTag[]`), `gameWithDetailsSchema`, `catalogSearchHitSchema`, `catalogGameSchema`; tipos inferidos en `game.ts` y exportados. _Verif.: `schemas/game.test.ts` con tests de tipos (`expectTypeOf`) de cada forma._ Nota: `CatalogRef` lleva además `hasPage`, para mostrar sin enlace los juegos que no se pueden añadir (caso límite de la spec).
- [x] B3. Esquemas de entrada: `catalogSearchQuerySchema` (`q` limpiado, 2–100), `addCatalogGameSchema` (`igdbId` entero > 0), `gameCreateInputSchema` (unión `{ title }` | `{ igdbId }`) y `catalogEntryInputSchema` (`igdbId` + campos de la entrada sin `gameId`, con sus reglas). _Verif.: tests: `q` de 1 y 101 caracteres falla, `igdbId` 0/negativo/decimal/texto falla, la unión acepta cada forma y rechaza las dos a la vez, la entrada aplica las reglas de `journalEntryInputSchema`._
- [x] B4. `errors.ts`: `provider_unavailable`. _Verif.: `npm run typecheck` en todos los workspaces (fallará `ERROR_STATUS` hasta E7; se completa allí)._

> Desde B2, la API y la web no compilan hasta adaptar `Game` (bloques D y G). Esos bloques se hacen seguidos; `typecheck` completo se exige al final de G1.

## Bloque C — Proveedor IGDB en la API (RF-1, RF-2, RF-5; plan §2, §3.2)

- [x] C1. `config/env.ts`: `IGDB_CLIENT_ID` e `IGDB_CLIENT_SECRET` obligatorias y no vacías; `.env.example` con los pasos de la consola de Twitch (sin valores). _Verif.: `env.test.ts`: falta cada una, vacía, y el mensaje no contiene valores (CA 1)._
- [x] C2. `services/catalog/provider.ts`: interfaz `GameCatalogProvider`, tipo `CatalogGameData` y `ProviderUnavailableError`. _Verif.: typecheck._
- [x] C3. `igdb/twitchToken.ts`: pide el token, lo guarda con su caducidad (renueva 60 s antes), una sola renovación compartida, `invalidate()`. _Verif.: `twitchToken.test.ts` con `fetch` falso y `vi.setSystemTime`: una petición para dos llamadas, renovación tras caducar, tres llamadas simultáneas = una petición, error de Twitch → `ProviderUnavailableError` sin el secreto en el mensaje (CA 2)._ Nota: las credenciales van en el cuerpo `x-www-form-urlencoded`, no en la dirección, para que el secreto no acabe en un registro de URL.
- [x] C4. `igdb/requestQueue.ts`: como mucho 4 inicios por segundo y 8 abiertas. _Verif.: `requestQueue.test.ts` con temporizadores simulados: 10 tareas → 4 en el primer segundo; con 8 colgadas la 9.ª espera a que acabe una; un fallo no bloquea la cola._
- [x] C5. `igdb/igdbClient.ts`: `post(endpoint, query)` con cabeceras `Client-ID`/`Authorization`, timeout de 8 s, `401` → invalida y reintenta una vez, `429`/`5xx`/timeout/red → `ProviderUnavailableError`. _Verif.: `igdbClient.test.ts`: cabeceras y cuerpo enviados, reintento tras `401` (y segundo `401` → error), cada fallo → error, el error no contiene token ni secreto (CA 2, CA 5, CA 6)._
- [x] C6. `igdb/queries.ts`: `searchQuery(text)` (tipos por nombre: Main Game, Remake, Remaster, Expanded Game; `version_parent = null`; límite 20), `gameQuery(id)` y `timeToBeatQuery(id)`, solo con campos no obsoletos. _Verif.: `queries.test.ts` con el texto exacto de cada consulta; un texto con `"; where id = 1;` queda limpio dentro de la cadena (CA 3)._
- [x] C7. `igdb/mapping.ts`: URL de imágenes por tamaño (`cover_big`, `screenshot_big`; solo `https://images.igdb.com`), tiendas por dominio + "official" (descarta wikis y redes), `ReleaseDate` desde `first_release_date` + `date_format`, desarrolladoras/editoras, franquicia, notas redondeadas con su número, clasificaciones (`organization`/`rating_category`), tiempos, vídeos (`video_id`), DLC/expansiones/similares (`CatalogRef`), géneros/temas/modos como `GameTag` con `slug`. _Verif.: `mapping.test.ts` con JSON de ejemplo: juego completo, juego vacío, URL `http:` o de otro dominio descartada, tiendas reconocidas y desconocidas, precisión de fecha (día, mes, trimestre, año, sin fecha)._ Nota: las tiendas de móvil y Meta se guardan como `other` (la spec pide mostrar las tiendas desconocidas con su dominio); wikis y redes sociales se descartan, como dice el plan.
- [x] C8. `igdb/igdbProvider.ts`: `search` y `getGame` (dos peticiones en paralelo: `games` y `game_time_to_beats`; `undefined` si no existe o no es de un tipo permitido). `test/fakeCatalog.ts`: proveedor falso (dos juegos con el mismo título, uno sin portada, uno con fecha por anunciar, uno con similares y DLC) con un interruptor "caído". _Verif.: `igdbProvider.test.ts` con `fetch` falso: búsqueda convertida, ficha unida con su tiempo, id inexistente → `undefined`._
- [x] C9. **(Necesita la clave de IGDB del usuario.)** Script de comprobación (`scripts/igdbProbe.ts`, solo desarrollo, no se ejecuta en los tests) que consulta `game_types`, `website_types`, `date_formats`, la lista de `genres`/`themes`/`game_modes` con `slug`, y una ficha real (p. ej. Hollow Knight); fijar en `queries.ts`/`mapping.ts` los valores que difieran de lo previsto (nombres de tipos, formatos de fecha, plantilla de imágenes) y guardar la lista de `slug` para H1. _Verif.: el script imprime los valores; tests de C6/C7 actualizados si algo cambió; anotar el resultado aquí._ Pendiente: `apps/api/.env` aún no tiene las variables de IGDB. Hecho el 2026-12-02 con la clave real: tipos de juego, de web y de fecha, `slug` de géneros, temas y modos, clasificaciones, tiempo para terminarlo e imágenes coinciden. Hallazgo: juguetes y discos figuran como juegos principales (cambio 1, bloque N).

## Bloque D — Modelo y servicios de la API (RF-7, RF-11, RF-12, RF-13, RF-21, RF-23; plan §3.2)

- [x] D1. `Game.model.ts`: `igdbId?`, `genres` como subdocumentos `{ slug?, name }`, `details?`, `catalogFetchedAt?`; índices `games_live_title_unique` = `{ userId, normalizedTitle, igdbId }` y `games_live_igdb_unique` = `{ userId, igdbId }` (parcial: vivo y `igdbId` numérico); `toGame` (sin `details`) y `toGameWithDetails`, tolerantes con documentos antiguos (géneros en texto, `developer`, `description`). _Verif.: `models.test.ts`: lista de índices; dos propios con el mismo título → `E11000`; propio + IGDB con el mismo título y dos IGDB con el mismo título conviven; el mismo `igdbId` dos veces → `E11000`; documento antiguo insertado con el driver → `toGame`/`toGameWithDetails` correctos (CA 12, CA 27)._
- [x] D2. Adaptar `games.service`, `entries.service`, `bookmarks.service`, `test/factories.ts` (`insertGame` con `igdbId`/`details` opcionales) y los tests existentes a la nueva forma de `Game`. _Verif.: `npm test -w @game-journal/api` pasa; `npm run typecheck -w @game-journal/api`._
- [x] D3. `catalog.service.ts`: `search(userId, text)` con `collectionGameId` (una consulta `$in`) y `getCatalogGame(userId, igdbId)` (`not_found` si el proveedor no lo tiene). _Verif.: `catalog.service.test.ts` con el proveedor falso: marca los que están en la colección (no los quitados ni los de otro jugador), `not_found`, proveedor caído → `ProviderUnavailableError` (CA 9)._
- [x] D4. `games.service.addFromCatalog(userId, igdbId)`: copia con `catalogFetchedAt`; `duplicate_game` si ya está (también por choque de índice). _Verif.: `games.service.test.ts`: añade con sus datos, segunda vez → `duplicate_game`, dos en paralelo → uno creado y un `duplicate_game`, id inexistente → `not_found`, otro jugador puede añadir el mismo (CA 10, CA 11)._
- [x] D5. `games.service.getGame` con detalles y actualización a los 7 días (proyección sin `details` en `listGames`). _Verif.: test: copia de 8 días actualizada y con `catalogFetchedAt` nuevo; copia de 1 día sin llamar al proveedor (espía); proveedor caído o `not_found` → la copia, sin error; juego propio sin llamar (CA 18)._
- [x] D6. `restoreGame` con la regla nueva: choque por `igdbId` en los de IGDB, por título solo entre propios. _Verif.: tests: quitar un juego de IGDB, volver a añadirlo y deshacer → `duplicate_game`; deshacer un propio cuando hay uno de IGDB con el mismo título → funciona (CA 20)._
- [x] D7. `entries.service.createEntryFromCatalog(userId, igdbId, fields)`: ficha fuera de la transacción; en la transacción, juego vivo con ese `igdbId` o nuevo + entrada. _Verif.: tests: crea juego y entrada; con el juego ya en la colección sin entrada, solo crea la entrada; con entrada → `duplicate_entry` y nada nuevo; si crear la entrada falla (simulado) no queda el juego; proveedor caído → error sin escribir nada (CA 23, CA 24)._

## Bloque E — Rutas, errores, límites y semilla de la API (RF-3 a RF-6, RF-24; plan §3.2)

- [x] E1. `ERROR_STATUS.provider_unavailable = 503`; el controlador del catálogo convierte `ProviderUnavailableError` en `ApiError('provider_unavailable')`. _Verif.: test de `ApiError`; typecheck en todos los workspaces._ Nota: la conversión a `provider_unavailable` está en `services/catalog/fromCatalog.ts`, no en el controlador, porque también la usan añadir juego y crear la entrada desde el catálogo. El estado 503 se comprueba en los tests de rutas.
- [x] E2. `createApp({ jwtSecret, rateLimits, catalog })`; `server.ts` crea el adaptador IGDB con las variables de entorno; `test/api.ts` y `test/webServices.ts` usan el proveedor falso (con acceso para "caerlo"). _Verif.: typecheck; los tests existentes pasan._
- [x] E3. `routes/catalog.routes.ts` + controlador: `GET /catalog/search?q=` y `GET /catalog/:igdbId` detrás de `authenticate`. _Verif.: `catalog.routes.test.ts`: resultados con `collectionGameId`, `q` vacío/1/101 caracteres → `invalid`, `:igdbId` no numérico o inexistente → `not_found`, sin sesión → `unauthorized`, proveedor caído → 503 `provider_unavailable` sin detalles y `expectNoInternalFields` (CA 4, CA 5, CA 6, CA 7)._
- [x] E4. `POST /games` con `gameCreateInputSchema` (título o `igdbId`) y `GET /games/:id` con `GameWithDetails`. _Verif.: `games.routes.test.ts`: `{ igdbId }` → 201 con el juego, repetido → 409 `duplicate_game`, `{ title }` como antes, `GET /games` sin `details`, `GET /games/:id` con `details` (CA 10, CA 11, CA 12)._
- [x] E5. `POST /entries/from-catalog` → 201 `{ game, entry }`. _Verif.: `entries.routes.test.ts`: crea ambos, valores no válidos → `invalid` sin escribir nada, `duplicate_entry`, proveedor caído → 503 (CA 23, CA 24)._
- [x] E6. Límite `catalog` por jugador (60/min, `keyGenerator: req.userId`) en `/catalog/*`; `TEST_RATE_LIMITS` lo sube. _Verif.: test con el límite real: la petición 61 → 429 `rate_limited`, otro jugador no se ve afectado (CA 4)._
- [x] E7. Con el proveedor caído, `games`, `entries` y `bookmarks` responden como siempre. _Verif.: test en `catalog.routes.test.ts` o `isolation.test.ts` (CA 5)._
- [x] E8. Semilla: `sampleData.ts` deja de importar de la web y crea/restablece la cuenta demo sin juegos ni entradas (y cierra sus sesiones); actualizar el mensaje de `seed.ts`. _Verif.: test de la semilla: dos ejecuciones dejan la cuenta sin juegos, entradas ni marcapáginas; `grep` no encuentra imports de `apps/web` en `scripts/` (CA 28)._

## Bloque F — Test de contrato de la API (plan §7)

- [x] F1. Ampliar `webServices.contract.test.ts` cuando existan los servicios web (tras G2): buscar, abrir la ficha, añadir, duplicado, ficha de un juego de la colección con detalles, entrada desde el catálogo y catálogo caído (`ServiceError` `provider_unavailable`). _Verif.: `npm test -w @game-journal/api -- src/contract`._

## Bloque G — Servicios de la web (plan §3.3)

- [x] G1. Datos mock (`mock/data/games.ts`, solo tests) con la nueva forma (unos de IGDB con `details`, otros propios, uno antiguo con géneros en texto) y `mock/data/catalog.ts`; adaptar los usos de `developer`/`description`/`genres` en la web y sus tests para que compilen. _Verif.: `npm run typecheck` en todos los workspaces; `npm test` pasa._ Nota: en los datos mock, Hollow Knight es de IGDB y el resto son propios con géneros solo con nombre (el caso del juego antiguo; en la web ya no existen géneros en texto, los convierte la API).
- [x] G2. `services/types.ts`: `CatalogService` (`search`, `getGame`), `GameService.getGame` → `GameWithDetails`, `addFromCatalog`, `JournalService.createEntryFromCatalog`; implementación HTTP (`services/http`). _Verif.: `http.test.ts` con `fetch` falso: rutas, cuerpos, `getGame` de catálogo → `undefined` ante `not_found`, 503 con formato de la API → `ServiceError('provider_unavailable')`._
- [x] G3. Mock: búsqueda y ficha sobre el catálogo fijo, `addFromCatalog` y `createEntryFromCatalog` con las reglas de duplicados y RF-13, `failCatalog(bool)` fuera de la interfaz (se reinicia en `resetSampleData`). _Verif.: `services.catalog.test.ts`: los mismos casos que D3, D4, D6 y D7._
- [x] G4. `ErrorState`: texto propio para `provider_unavailable` (es/en). _Verif.: `ErrorState.test.tsx`._

## Bloque H — Lógica pura y hooks de la web (RF-14, RF-17, RF-18; plan §3.3)

- [x] H1. Tablas `catalog.tags.genres/themes/modes` en `es.ts` y `en.ts` (por `slug`, de C9) y `lib/gameTags.ts` (`tagLabel`: traducción del `slug` si existe, si no `name`; un juego propio usa siempre `name`). _Verif.: `gameTags.test.ts` en los dos idiomas, `slug` desconocido, juego propio con texto; `i18n.test.ts` (mismas claves en los dos idiomas) (CA 16)._ Nota: los `slug` de las tablas son los conocidos de IGDB; se confirman en C9. Los `slug` quedan confirmados en C9.
- [x] H2. `lib/collectionView.ts`: filtro de género por clave de etiqueta (`slug` o nombre normalizado) y `availableGenres` con etiquetas; la URL lleva la clave. _Verif.: `collectionView.test.ts`: filtra juegos de IGDB por `slug` y propios por texto, clave desconocida en la URL se ignora (CA 16)._
- [x] H3. `lib/format.ts`: `formatReleaseDate` (día, mes, trimestre, año, "Por anunciar") y `formatHours`. _Verif.: `format.test.ts` en es/en._
- [x] H4. `lib/collectionLinks.ts`: conserva `catalog`; `catalogGamePath(igdbId, params)`. `lib/catalogSearch.ts`: `shouldSearch` y `mergeBookOptions`. _Verif.: `collectionLinks.test.ts`, `catalogSearch.test.ts` (quita del catálogo lo que ya está en la colección)._
- [x] H5. `hooks/useCatalogSearch`: espera de 300 ms, `submit()`, descarte de respuestas viejas, estados y `retry()`. _Verif.: `useCatalogSearch.test.tsx` con temporizadores simulados: escribir deprisa → una búsqueda, menos de 2 caracteres → ninguna, respuesta vieja descartada, error y reintento (CA 8)._
- [x] H6. `hooks/useCatalogGame`, `hooks/useGameDetail` (detalles + biblioteca en paralelo) y `hooks/useAddToCollection` (una ejecución a la vez; ante `duplicate_game` relee y devuelve el id). _Verif.: tests de cada hook._ Adelantado en G1: `useGameDetail` ya carga la ficha y la biblioteca (sin esto la web no compilaba). El resto (`useCatalogGame`, `useAddToCollection`) se completó en el bloque H.

## Bloque I — Colección (RF-12, RF-14, RF-19; plan §3.3)

- [x] I1. `features/collection/CatalogSearch.tsx` en `CollectionPage`: formulario con etiqueta, `?catalog=` con `replace`, tarjetas de resultado (portada, título, año, plataformas, enlace a la ficha), región `aria-live` con número de resultados y estados, "Reintentar". _Verif.: `CatalogSearch.test.tsx`: resultados y anuncio, sin resultados, catálogo caído y reintento, la URL guarda la búsqueda y al volver se recupera (CA 7, CA 8, CA 14; RF-14 con el catálogo caído)._
- [x] I2. "Añadir a mi colección" / "En tu colección" en los resultados; tras añadir, el botón cambia sin recargar, el foco queda en el control nuevo y el juego aparece en "mi colección" con "Sin entrada". _Verif.: tests de vista: añadir, duplicado desde otra pestaña (mock) muestra "En tu colección" (CA 9, CA 10, CA 11)._
- [x] I3. Estado vacío de la Colección que invita a buscar y lleva el foco al buscador. _Verif.: test de vista (CA 21)._
- [x] I4. "Quitar de mi colección" en el menú de la tarjeta y en la ficha (`gameRemovalTexts.ts`, es/en); un juego de IGDB quitado vuelve a salir como "Añadir a mi colección". _Verif.: tests de la 005 adaptados + test nuevo (CA 20)._
- [x] I5. `PolaroidCard`: portadas verticales con `object-cover` encuadradas arriba. _Verif.: revisión visual del usuario._ Hecho (`object-cover object-top`); pendiente de tu revisión visual. Ajuste del 2026-12-03 en el libro: las estrellas principales no saltan de línea y la portada es más grande en el móvil (`CoverAndRating`); medido en Chrome sin ventana a 360, 390, 768, 846, 1280 y 1920 px, pendiente de tu revisión.

## Bloque J — Fichas (RF-9, RF-10, RF-15, RF-16, RF-18; plan §3.3)

- [x] J1. `components/ui/ExternalLink` (`target="_blank"`, `rel="noopener noreferrer"`, texto oculto "se abre en otra pestaña"; solo `https:`). _Verif.: test: atributos, texto para lectores, una URL `http:` no se pinta (CA 15)._
- [x] J2. `components/GameSheet/`: cabecera (portada, título, fecha, plataformas, desarrolladoras, editoras, franquicia, notas, clasificaciones), descripción e historia (`lang="en"` y nota en español), etiquetas traducidas, tiempo para terminarlo, capturas (`alt`, `lazy`), tráileres y tiendas con `ExternalLink`, DLC/expansiones como lista, similares enlazados a su ficha de catálogo; cada bloque sin datos no se pinta. _Verif.: `GameSheet.test.tsx`: juego completo, juego vacío, `lang="en"` y nota según el idioma, etiquetas en inglés y español, nombres de tiendas como texto (CA 13, CA 15, CA 16, CA 17)._ Nota: es un solo archivo, `components/GameSheet.tsx`, no una carpeta.
- [x] J3. `features/collection/CatalogGamePage.tsx` + ruta `collection/catalog/:igdbId`: `GameSheet`, "Añadir a mi colección", `navigate` con `replace` a `/collection/:gameId` si ya está o tras añadir, "No encontrado", `ErrorState` con el catálogo caído, `h1`, `useDocumentTitle`, "Volver a la Colección" con la búsqueda. _Verif.: `CatalogGamePage.test.tsx` con `renderRoutes`: cada caso; la navegación marca la Colección (CA 13, CA 14)._
- [x] J4. `GameDetailPage` sobre `GameSheet` y `useGameDetail` (detalles), manteniendo sus acciones (entrada, quitar) y la ficha de un juego propio o antiguo. _Verif.: tests de la 006 adaptados; juego antiguo con géneros en texto (CA 19, CA 27)._

## Bloque K — Diario (RF-20 a RF-22; plan §3.3)

- [x] K1. `DraftGame` gana `{ kind: 'catalog'; igdbId; title; coverUrl? }`; `entryDraft` y `validateDraft` lo aceptan. _Verif.: `entryDraft.test.ts`._
- [x] K2. `GameSearchCombobox` con `useCatalogSearch`: grupos "En tu colección" y "Del catálogo" (`role="group"`), opción de crear juego propio, anuncios (resultados, "Buscando en el catálogo…", "El catálogo no está disponible"), juego con entrada → ir a la entrada. _Verif.: `GameSearchCombobox.test.tsx`: grupos y teclado entre ellos, un juego de la colección no se repite en el catálogo, catálogo caído conserva la colección y crear (CA 22, CA 25, CA 26)._ Nota: el buscador del libro muestra hasta 8 resultados del catálogo, como con la colección.
- [x] K3. `EditFirstPage`/`EditSpread`: título, portada y nota "Se añadirá a tu colección al guardar la entrada" para `catalog`. _Verif.: tests de las páginas de edición (CA 23)._
- [x] K4. `useBookEditing.save` + `useJournalActions.createEntryFromCatalog`: una sola llamada para `catalog`; los propios siguen con `createGame` + `createEntry`. _Verif.: `useBookEditing.test.tsx` y `JournalBook.writing.test.tsx`: guardar crea juego y entrada y el libro va a la entrada, cancelar no añade nada, un fallo deja el borrador sin juego añadido, `duplicate_entry` (CA 23, CA 24)._

## Bloque L — Pie y atribución (RF-25)

- [x] L1. `app/layout/AppFooter.tsx` en `AppLayout` ("Datos de juegos: IGDB.com" con `ExternalLink`), el margen de la `MobileNav` pasa al pie. _Verif.: test de `AppLayout`: un landmark `contentinfo` con el enlace; revisión visual a 360 px (CA 29)._ Hecho y con test (`AppFooter.test.tsx`); pendiente de la revisión visual a 360 px.

## Bloque N — Solo videojuegos y orden (cambio 1; RF-3, RF-14, RF-20, RF-27)

- [x] N1. Contrato: `releaseDate` en `CatalogSearchHit`. _Verif.: test de tipos._
- [x] N2. Adaptador de IGDB: hasta 500 coincidencias, solo publicados y videojuegos, los 20 más conocidos; ficha y similares con la misma regla. _Verif.: tests de `queries`, `mapping` e `igdbProvider` (juguete, disco, mixto, sin plataforma, sin publicar, corte a 20)._
- [x] N3. Web: la Colección ordena del más reciente al más antiguo; el Diario no cambia de orden. _Verif.: test de `newestFirst` y de `CatalogSearch`._
- [x] N4. Comprobar con IGDB real "toy", "batman", "hollow", "doom" y "zelda". _Verif.: sondeo desde la API y revisión del usuario (sin juguetes ni discos)._ Sondeo hecho: sin juguetes ni discos en las cinco búsquedas; pendiente de tu revisión.

## Bloque O — La ficha del juego (cambio 2; RF-28 a RF-30)

- [x] O1. Datos en dos columnas y portada al lado solo en pantallas anchas. _Verif.: medición a 360, 768 y 1920 px y revisión del usuario (CA 32)._ Medido en Chrome sin ventana a 360, 768, 1280 y 1920 px; pendiente de tu revisión.
- [x] O2. `ScreenshotGallery`. _Verif.: tests de abrir, pasar con botones y teclado, cerrar y foco (CA 33)._
- [x] O3. `TrailerList` con miniaturas. _Verif.: test de la miniatura y del enlace (CA 34)._
- [x] O4. Como máximo 6 juegos similares. _Verif.: test de `GameSheet` (CA 35)._

## Bloque M — Verificación final

Hecho el 2026-12-03 (`/sdd-verify`): tipos, lint, build y formato correctos; pruebas 349 (API), 1629 (web) y 82 (contratos). Los 35 criterios tienen prueba o comprobación manual. El usuario confirmó ese día las comprobaciones manuales (buscador, aspecto a 360/768/1280 px, teclado, lector de pantalla y flujos), con lo que quedan cerradas I5, L1, N4, O1, M3 y M4. En la verificación se añadió la prueba de vista del orden (CA 7), que faltaba para N3.


- [x] M1. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y `npx prettier --check .` pasan (CA 31).
- [x] M2. Recorrer los CA 1–31 y comprobar que cada uno tiene su test pasando o su comprobación manual hecha; anotar aquí los que dependan del usuario.
- [x] M3. **Manual, con la clave real (usuario):** buscar "hollow", "doom" (dos juegos con el mismo título) y "resident evil 4" (remake); añadir desde el resultado y desde la ficha; ficha completa (tiendas, tráileres, similares, tiempo, clasificación); escribir una entrada desde el Diario con un juego del catálogo y cancelar otra; quitar y deshacer; interfaz en inglés.
- [x] M4. **Manual (usuario):** teclado completo en la búsqueda, los resultados, la ficha y el combobox del libro; lector de pantalla en la búsqueda (anuncios) y en los enlaces externos; responsive a 360, 768 y 1280 px; portadas verticales en las tarjetas; el pie no queda tapado por la barra inferior (CA 29, CA 30).
- [x] M5. Documentos: `CLAUDE.md` (variables `IGDB_*`, semilla vacía, catálogo, `provider_unavailable`, rutas y piezas nuevas, proveedor falso en los tests), README (clave de IGDB, cuenta demo vacía), memoria del proyecto; estado de spec → `Implementada`, plan → `Implementado`, tareas → `Implementadas` (lo hace `/sdd-verify`).
