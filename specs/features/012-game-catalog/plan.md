# 012 — Game Catalog (IGDB) · Plan

- **Estado:** Implementado
- **Spec:** `spec.md` (Aprobada)

## 1. Enfoque

La feature tiene tres capas, y se construye de abajo arriba para que cada bloque se verifique sin la red:

1. **Documentos base y contratos.** Primero se actualizan `data-model.md`, `architecture.md`, el PRD y `CLAUDE.md`, y se escribe el ADR-005. Después, los tipos nuevos en `contracts`: catálogo, ficha, etiquetas y el error `provider_unavailable`.
2. **API.** Se añade un puerto `GameCatalogProvider` con dos implementaciones: el adaptador IGDB (token de Twitch, cola de peticiones, consultas, conversión) y un proveedor falso para los tests. Encima van el servicio y las rutas de catálogo, "añadir a mi colección", "entrada desde el catálogo" y la actualización de la copia. Por último, la semilla vacía.
3. **Web.** Servicios (HTTP y mock), textos y etiquetas, el buscador del catálogo en la Colección, la ficha compartida (de catálogo y de mi colección), el buscador del Diario y el pie con la atribución.

Al final se ejecuta el test de contrato (servicios de la web contra la API con el proveedor falso) y una prueba manual con la clave real.

## 2. Datos de IGDB comprobados

Comprobado en la documentación oficial (<https://api-docs.igdb.com>, leída el 2026-12-02):

- Token: `POST https://id.twitch.tv/oauth2/token?client_id=…&client_secret=…&grant_type=client_credentials` → `{ access_token, expires_in (s), token_type }`. Cabeceras: `Client-ID` y `Authorization: Bearer …`. Base: `https://api.igdb.com/v4/<endpoint>`, `POST` con la consulta Apicalypse en el cuerpo. La API de IGDB **no acepta peticiones desde el navegador** (CORS), así que hay que llamarla desde la API.
- Límites: **4 peticiones/s** y **8 abiertas a la vez**; al pasarse, `429`.
- Condiciones: gratis para uso **no comercial** según el acuerdo de desarrolladores de Twitch; el uso comercial requiere un acuerdo con IGDB.
- `games`: `category` está obsoleto y lo sustituye `game_type`; también están obsoletos `collection` (→ `collections`) y `status` (→ `game_status`). Las clasificaciones por edades usan `organization` y `rating_category`. `game_time_to_beats` tiene `game_id`, `hastily`, `normally` y `completely`, en **segundos**. `game_videos.video_id` es el id de YouTube. `release_dates` tiene `date` y `date_format`. `involved_companies` tiene los booleanos `developer` y `publisher`.

**No se pudo leer** (la página se corta): los valores de `game_types` y `website_types`, la plantilla de imágenes y cómo se escapan los textos en Apicalypse. Por eso:

- La **primera tarea de implementación con la clave real** consulta `game_types`, `website_types` y `date_formats` y fija sus valores en el adaptador, con un test que lo documente. La plantilla de imágenes conocida es `https://images.igdb.com/igdb/image/upload/t_<tamaño>/<image_id>.jpg` (`cover_big`, `screenshot_big`…) y se comprueba en esa misma tarea.
- El filtro de tipos se hace **por nombre** (`game_type.type`), no por número: "Main Game", "Remake", "Remaster" y "Expanded Game", más `version_parent = null` para quitar las ediciones. Si la tarea anterior muestra que hay ids estables, se usan los ids.
- El texto de búsqueda **no se escapa: se limpia**. Se quitan `"`, `\`, `;` y los caracteres de control, y se compactan los espacios. Así no hace falta conocer las reglas de escape de Apicalypse, y la consulta no se puede alterar.

## 3. Cambios por área

### 3.1 Contratos (`packages/contracts`)

`schemas/game.ts` (los tipos se infieren de Zod, como hasta ahora; la web solo importa los tipos):

```ts
GameTag      = { slug?: string; name: string }        // slug solo en juegos de IGDB
GameSource   = 'igdb' | 'custom'
Game         = {                                       // lo que necesitan las listas (Colección, Diario)
  id, title, source, igdbId?: number, coverUrl?, releaseYear?,
  platforms: string[], genres: GameTag[],
}
ReleaseDate  = { date: string /* YYYY-MM-DD */; precision: 'day' | 'month' | 'quarter' | 'year' }
StoreLink    = { store: StoreKind; url: string }       // StoreKind: 'official' | 'steam' | 'gog' | 'epic' | 'itch' | 'playstation' | 'xbox' | 'nintendo' | 'other'
GameDetails  = {                                       // la ficha (RF-9)
  releaseDate?: ReleaseDate, summary?, storyline?,
  themes: GameTag[], gameModes: GameTag[],
  developers: string[], publishers: string[], franchise?: string,
  ratings: { critics?: { score, count }; players?: { score, count } },
  ageRatings: { organization: string; rating: string }[],
  timeToBeat?: { hastily?: number; normally?: number; completely?: number },   // segundos
  screenshots: string[], videos: { name: string; youtubeId: string }[],
  stores: StoreLink[],
  dlcs: CatalogRef[], expansions: CatalogRef[], similarGames: CatalogRef[],
}
CatalogRef        = { igdbId: number; title: string; coverUrl?: string }
GameWithDetails   = Game & { details: GameDetails }    // GET /games/:id
CatalogSearchHit  = { igdbId, title, coverUrl?, releaseYear?, platforms: string[], collectionGameId?: string }
CatalogGame       = { igdbId, title, coverUrl?, releaseYear?, platforms, genres, details: GameDetails, collectionGameId?: string }
```

Esquemas de entrada: `catalogSearchQuerySchema` (`q`: se limpia, de 2 a 100 caracteres), `addCatalogGameSchema` (`{ igdbId: int > 0 }`) y `catalogEntryInputSchema` (`{ igdbId }` + los campos de `JournalEntryInput` salvo `gameId`, reutilizando sus reglas). `cleanCatalogQuery` vive en `text.ts`, junto a `cleanTitle`, porque la usan la web (para decidir si se busca) y la API.

`developer` y `description` desaparecen de `Game` y pasan a `details` (`developers`, `summary`). `releaseYear` se queda en `Game` porque lo usan las tarjetas y el orden.

`errors.ts`: se añade `provider_unavailable`.

Tests de tipos (`expectTypeOf`) para las formas nuevas, como en la 009.

### 3.2 API (`apps/api`)

**Configuración.** `config/env.ts` añade `IGDB_CLIENT_ID` e `IGDB_CLIENT_SECRET` (obligatorios, no vacíos) y `.env.example` los documenta con los pasos de la consola de Twitch. `server.ts` crea el adaptador IGDB y se lo pasa a `createApp({ jwtSecret, rateLimits, catalog })`. Los tests pasan el proveedor falso.

**Proveedor** (`services/catalog/`; ningún archivo importa Express):

| Archivo | Contenido |
| --- | --- |
| `provider.ts` | Interfaz `GameCatalogProvider { search(text): Promise<CatalogSearchHit[]>; getGame(igdbId): Promise<CatalogGameData \| undefined>; }` y `ProviderUnavailableError`. |
| `igdb/twitchToken.ts` | Pide el token, lo guarda en memoria con su caducidad (renueva 60 s antes) y **comparte una sola renovación** entre peticiones simultáneas (el mismo patrón que el refresh de la web en la 011). `invalidate()` tras un `401`. |
| `igdb/requestQueue.ts` | Cola propia: como mucho 4 inicios por segundo y 8 abiertas a la vez. Sin dependencias. |
| `igdb/igdbClient.ts` | `post(endpoint, query)` con un timeout de 8 s (`AbortSignal.timeout`). Ante un `401` invalida el token y reintenta **una** vez; `429`, `5xx`, timeout o error de red → `ProviderUnavailableError`. Nunca incluye el token ni el secreto en sus errores. |
| `igdb/queries.ts` | `cleanSearchText`, `searchQuery(text)` y `gameQuery(id)` (Apicalypse), más `timeToBeatQuery(id)`. Son funciones puras con tests de su texto exacto. |
| `igdb/mapping.ts` | JSON de IGDB → tipos de `contracts`: URL de imagen por tamaño (portada `cover_big`, capturas `screenshot_big`), `https:` obligatorio (y dominio `images.igdb.com` para las imágenes), tiendas reconocidas **por dominio** (`store.steampowered.com`, `gog.com`, `epicgames.com`, `itch.io`, `playstation.com`, `xbox.com`/`microsoft.com`, `nintendo.com`) más el tipo "official"; descarta las demás webs (wikis, redes sociales). También convierte `first_release_date` + `date_format` en `ReleaseDate`, las compañías en desarrolladoras/editoras y las notas (redondeadas). |
| `igdb/igdbProvider.ts` | Une las piezas. Para la ficha hace dos peticiones en paralelo: `games` y `game_time_to_beats`. |
| `test/fakeCatalog.ts` | Proveedor falso con unos pocos juegos fijos (dos con el mismo título, uno sin portada, uno con fecha por anunciar) y un interruptor para simular que está caído. |

**Modelo** (`models/Game.model.ts`):

- Campos nuevos: `igdbId?: number`, `genres: GameTag[]` (subdocumentos `{ slug?, name }`), `details?` (subdocumento con `GameDetails`) y `catalogFetchedAt?: Date`.
- **Sin migración** (RF-23): `toGame` acepta los documentos antiguos. Si un género es texto, se convierte en `{ name }`; `developer` y `description` antiguos pasan a `details.developers` y `details.summary`. `source` no se guarda: es `igdb` si hay `igdbId`.
- Índices:
  - `games_live_title_unique` pasa a `{ userId, normalizedTitle, igdbId }`. Para un juego propio, `igdbId` falta y cuenta como `null`, así que dos propios con el mismo título chocan. Uno propio y uno de IGDB no chocan, y dos de IGDB con el mismo título tampoco.
  - Índice nuevo `games_live_igdb_unique`: `{ userId, igdbId }` único y parcial (`deletedAt: null`, `igdbId: { $type: 'number' }`).
  - `connectDatabase` ya hace `syncIndexes()`, que borra el índice anterior al arrancar.

**Servicios:**

- `catalog.service.ts`:
  - `search(userId, text)`: pide la búsqueda al proveedor y marca `collectionGameId` con **una** consulta `$in` sobre los `igdbId` de los resultados.
  - `getCatalogGame(userId, igdbId)`: devuelve la ficha y `collectionGameId`; `not_found` si el proveedor no la tiene.
- `games.service.ts`:
  - `addFromCatalog(userId, igdbId)`: pide la ficha a IGDB, guarda la copia y responde `201` con el juego. Si el jugador ya lo tiene, `duplicate_game`, también cuando dos peticiones chocan en el índice.
  - `getGame` devuelve `GameWithDetails` y, si el juego es de IGDB y `catalogFetchedAt` tiene más de 7 días, pide la ficha de nuevo. Si la consigue, actualiza la copia y `catalogFetchedAt`. Si falla o recibe `not_found`, se queda con la copia, sin error.
  - `listGames` devuelve solo `Game`, sin `details`, con una proyección que deja fuera ese campo.
  - `restoreGame`: el choque se comprueba por `igdbId` en los juegos de IGDB y por título solo entre los propios.
- `entries.service.ts`: `createEntryFromCatalog(userId, igdbId, fields)`.
  - El cuerpo ya llega validado.
  - Primero pide la ficha al proveedor, **fuera** de la transacción.
  - Luego, en una sola transacción: busca el juego vivo con ese `igdbId` o lo crea con la copia, y crea la entrada. Si el juego ya tiene entrada, `duplicate_entry`.
  - Si la transacción falla, no queda nada.

**Rutas** (todas detrás de `authenticate`):

| Ruta | Respuesta |
| --- | --- |
| `GET /catalog/search?q=` | `CatalogSearchHit[]` (hasta 20) |
| `GET /catalog/:igdbId` | `CatalogGame`; `not_found` si el id no es un número o no existe |
| `POST /games` | `{ title }` como hasta ahora **o** `{ igdbId }`; un esquema de unión decide el caso |
| `GET /games/:id` | `GameWithDetails` (con la actualización de la copia) |
| `POST /entries/from-catalog` | `{ igdbId, ...campos de la entrada }` → `201` con `{ game, entry }` |

**Errores.** `ERROR_STATUS.provider_unavailable = 503`. `ProviderUnavailableError` se convierte en `ApiError('provider_unavailable')` en el controlador. El `errorHandler` no cambia.

**Límite por jugador.** `rateLimits.ts` añade `catalog` (Suposición: 60 peticiones por minuto por jugador, con `keyGenerator: req.userId`, como `password`). Se aplica a `/catalog/*`. `TEST_RATE_LIMITS` lo sube, y un test propio usa el límite real.

**Semilla.** `scripts/sampleData.ts` deja de importar los datos del mock de la web (desaparece la excepción temporal de la 009). Ahora crea o restablece la cuenta demo **sin juegos ni entradas** y cierra sus sesiones.

### 3.3 Web (`apps/web`)

**Servicios** (`services/types.ts`, `http/`, `mock/`):

- `CatalogService` nuevo: `search(text)` y `getGame(igdbId)` (este devuelve `undefined` ante `not_found`).
- `GameService`: `getGame(id)` devuelve `GameWithDetails | undefined`, y se añade `addFromCatalog(igdbId)`.
- `JournalService`: se añade `createEntryFromCatalog(igdbId, fields)` → `{ game, entry }`.
- El **mock** (solo para los tests) añade:
  - un catálogo fijo (`mock/data/catalog.ts`) con búsqueda simple, las mismas reglas de duplicados y un `failCatalog(bool)` fuera de la interfaz, para simular IGDB caído;
  - los datos de ejemplo (`mock/data/games.ts`) con la nueva forma: unos de IGDB (con `details`) y otros propios.
- `ErrorState` y los avisos muestran un texto propio para `provider_unavailable`: "El catálogo no responde ahora mismo".

**Lógica pura** (`lib/`):

- `lib/gameTags.ts`: `tagLabel(t, kind, tag)` devuelve la traducción del `slug` si existe y, si no, `tag.name`. Las tablas `genres`, `themes` y `modes` viven en `es.ts` y `en.ts` como `Record<string, string>` dentro de `catalog.tags`, así que una etiqueta desconocida no rompe el tipado.
- `lib/collectionView.ts`: el filtro de género trabaja con una clave por etiqueta (el `slug` o, si no lo hay, `normalizeTitle(name)`), y la etiqueta visible se traduce. El parámetro `genre` de la URL lleva esa clave.
- `lib/catalogSearch.ts`: `shouldSearch(text)` (2 caracteres o más tras `cleanCatalogQuery`) y `mergeBookOptions(collectionMatches, catalogHits)`, que quita del grupo del catálogo los juegos que ya están en la colección.
- `lib/format.ts`: `formatReleaseDate(releaseDate, locale)` según la precisión ("2027", "T3 2027", "marzo de 2027", fecha completa) y `formatHours(seconds, locale)`.
- `lib/collectionLinks.ts`: conserva también `catalog` entre las claves de la Colección; nuevo `catalogGamePath(igdbId, params)`.
- `lib/gameSearch.ts`: sin cambios de comportamiento (sigue buscando en la colección).

**Hooks:**

- `hooks/useCatalogSearch(text)`: espera 300 ms tras dejar de escribir (o busca al momento con `submit()`). Descarta las respuestas viejas con un contador de petición y devuelve `idle | loading | success | error`, más `retry()`. La usan la Colección y el Diario.
- `hooks/useCatalogGame(igdbId)` (sobre `useAsync`) y `hooks/useGameDetail(gameId)`. Este último pasa a cargar en paralelo `games.getGame(id)` (los detalles y la actualización de la copia) y la biblioteca (para saber si tiene entrada).
- `hooks/useAddToCollection()`: llama a `addFromCatalog` y, ante `duplicate_game`, vuelve a leer para obtener el id. Una sola ejecución a la vez.

**Componentes y vistas:**

- `features/collection/CatalogSearch.tsx`: formulario con su etiqueta, en la Colección, encima de la cuadrícula de "mi colección" y separado de sus filtros.
  - El parámetro de la URL es `?catalog=` y se escribe con `replace`, como la búsqueda de la 004.
  - Los resultados son tarjetas `PolaroidCard` con `href` a la ficha y, en la acción, "Añadir a mi colección" o "En tu colección" (enlace a `/collection/:gameId`).
  - Tiene una región `aria-live` educada con el número de resultados y los estados, y "Reintentar" cuando falla.
  - Tras añadir un juego, el foco se queda en el nuevo control de esa tarjeta.
- `features/collection/CollectionPage`:
  - El estado vacío (RF-19) lleva el foco al buscador del catálogo.
  - La acción del menú se llama "Quitar de mi colección", con textos nuevos en `gameRemovalTexts.ts` (confirmación y aviso).
- `components/GameSheet/`: la ficha compartida.
  - Muestra cabecera (portada, título, fecha, plataformas, desarrolladoras, editoras, franquicia, notas, clasificación por edades), descripción e historia (`lang="en"` y la nota RF-18 en español), géneros, temas y modos, tiempo para terminarlo, capturas (una cuadrícula con `alt` y `loading="lazy"`), tráileres y tiendas como enlaces externos (`ExternalLink`: `target="_blank"`, `rel="noopener noreferrer"` y el texto oculto "(se abre en otra pestaña)"), DLC y expansiones como lista, y juegos similares enlazados a su ficha de catálogo.
  - Cada bloque sin datos no se pinta. Las acciones llegan por props, así que la ficha no sabe de servicios.
- `features/collection/CatalogGamePage.tsx` (`/collection/catalog/:igdbId`):
  - `GameSheet` más "Añadir a mi colección".
  - Si `collectionGameId` existe al cargar, o tras añadir, `navigate('/collection/:gameId', { replace: true })`.
  - Muestra "No encontrado" si el id no existe y `ErrorState` si el catálogo está caído.
  - Un `h1` y `useDocumentTitle`.
- `features/collection/GameDetailPage.tsx`: la cabecera y las acciones de ahora (entrada y quitar), con el cuerpo pasado a `GameSheet`.
- `app/routes.tsx`: se añade `collection/catalog/:igdbId`. Su segmento estático gana a `collection/:gameId`, y la navegación sigue marcando la Colección porque cuelga de `/collection`.
- **Diario:**
  - `lib/entryDraft.ts` amplía `DraftGame` con `{ kind: 'catalog'; igdbId: number; title: string; coverUrl?: string }`.
  - `GameSearchCombobox` usa `useCatalogSearch` y muestra dos grupos (`role="group"` con su nombre): "En tu colección" y "Del catálogo". Después va la opción "Añadir «título» como juego nuevo", que solo aparece si ningún juego de la colección tiene ese título, como ahora. Los textos que se anuncian incluyen "Buscando en el catálogo…" y "El catálogo no está disponible", y la colección y la opción de crear siguen funcionando.
  - `EditFirstPage` y `EditSpread` muestran, para `catalog`, el título, la portada y la nota "Se añadirá a tu colección al guardar la entrada".
  - `useBookEditing.save`: para `catalog` llama a `actions.createEntryFromCatalog(igdbId, draftToFields(draft))`, que es una sola operación. Los juegos propios siguen con `createGame` + `createEntry`, como ahora.
- `app/layout/AppFooter.tsx`: un `footer` dentro de la columna de contenido, después de `main`, con "Datos de juegos: IGDB.com" enlazado. El margen inferior que hoy deja sitio a la `MobileNav` (`pb-24` del `main`) pasa a este pie.
- `PolaroidCard`: las portadas de IGDB son verticales (3:4) y la foto de la tarjeta es cuadrada. Se mantiene el marco y se usa `object-cover` con el encuadre arriba. El usuario lo revisa en la comprobación visual.

**Textos** (`es.ts` y `en.ts`): la búsqueda y sus estados, la ficha (títulos de bloque, "Por anunciar", horas, notas, "(se abre en otra pestaña)", nombres de tiendas), el Diario (grupos, nota "se añadirá"), el pie, "Quitar de mi colección", `provider_unavailable` y las tablas de etiquetas (unos 23 géneros, 22 temas y 6 modos de IGDB, por `slug`). Los `slug` se comprueban con la clave real en la tarea del §2.

## 4. Decisiones técnicas

| Decisión | Justificación | Alternativa descartada |
| --- | --- | --- |
| Puerto `GameCatalogProvider` inyectado en `createApp` | Los tests nunca usan la red, y cambiar de proveedor solo toca el adaptador. | Llamar a IGDB directamente desde los servicios (no se puede probar sin red). |
| Cola, token y timeout propios, con `fetch` de Node | Son unas decenas de líneas; la constitución prefiere la plataforma. | `bottleneck`/`p-limit` (otra dependencia para algo pequeño); clientes de IGDB de npm (poco mantenidos y sin tipos fiables). |
| Texto de búsqueda **limpiado** (sin `"`, `\`, `;` ni caracteres de control) | No depende de reglas de escape que la documentación no deja leer; para buscar títulos no se pierde nada. | Escapar con `\"` (sin confirmar en la documentación). |
| Filtro de tipos por nombre (`game_type.type`) y `version_parent = null` | La documentación no da los ids de `game_types`; un nombre no cambia en silencio. | Usar ids numéricos sin confirmar; usar `category` (obsoleto). |
| `Game` ligero para listas y `GameWithDetails` para la ficha | La Colección no carga capturas, tráileres ni similares de todos los juegos. | Un solo `Game` con todo (respuestas grandes). |
| Copia en el mismo documento `Game` (`details`, `catalogFetchedAt`) | Una lectura por ficha; quitar y deshacer siguen funcionando igual (005). | Colección `CatalogCache` compartida entre jugadores (más piezas; se puede añadir si el límite de IGDB se queda corto). |
| Juegos antiguos leídos tal cual (`toGame` tolerante) | RF-23: sin migración; no hay datos de producción. | Script de migración. |
| Unicidad con `{ userId, normalizedTitle, igdbId }` + `{ userId, igdbId }` | Expresa RF-13 con índices parciales de MongoDB (que no admiten `$exists: false` ni `$ne`). | Guardar `source` y filtrar por él (habría que migrar los documentos antiguos). |
| `POST /entries/from-catalog` en una transacción | RF-21: añadir y crear la entrada en una sola operación. | Añadir el juego y después crear la entrada desde la web (deja juegos sueltos si falla). |
| Tiendas reconocidas por dominio | No depende de los ids de `website_types`, que no se pudieron confirmar; el dominio es lo que se enlaza. | Solo por tipo de IGDB. |
| Imágenes enlazadas desde `images.igdb.com` | Es su uso previsto; no se guardan imágenes (eso es la 013). | Descargar y servir las imágenes desde la API. |
| Búsqueda con espera de 300 ms y descarte de respuestas viejas en un hook | Una petición por pausa, no por tecla; sin librería de datos (§6 #7 de la arquitectura). | TanStack Query. |
| Sin caché de búsquedas en la API | La espera de la web y el límite por jugador bastan para un uso personal. | Caché en memoria (se añade si las pruebas muestran `429`). |

## 5. Dependencias nuevas

Ninguna. El adaptador usa `fetch`, `AbortSignal.timeout` y `URL` de Node 22, y la web, lo que ya tiene.

## 6. Impacto en documentos base

Se actualizan **en el primer bloque de tareas**, antes del código:

- **ADR-005 (nuevo):** proveedor de juegos IGDB, solo desde la API; búsqueda en vivo; copia en el juego del jugador con actualización a los 7 días; puerto con un proveedor falso para los tests; condiciones de uso (no comercial y atribución).
- **`data-model.md`:**
  - `Game`, `GameTag`, `GameDetails`, catálogo frente a colección y la regla de unicidad nueva.
  - "Eliminar" pasa a "quitar de mi colección".
  - Se cierran los dos puntos de "Pendiente de confirmar" (contenido de la Colección e idioma de los géneros).
- **`architecture.md`:**
  - §3: nueva decisión 12, el catálogo.
  - §4: la 012 queda descrita.
  - §5: sin dependencias nuevas.
  - §6 #4: decidido.
  - §7: el riesgo de datos externos queda mitigado.
- **PRD:** §0 (la relación Colección ↔ Diario deja de ser provisional), §5.2 (Colección: buscar en el catálogo y añadir), §5.3 (ficha completa), §7 (la 012 en curso) y la cuenta demo vacía.
- **`CLAUDE.md`:** variables `IGDB_*`, la semilla sin datos de ejemplo, el puerto del catálogo, `provider_unavailable`, las rutas y piezas nuevas de la web y el proveedor falso en los tests.
- **`README`:** cómo obtener la clave de IGDB.

## 7. Estrategia de verificación

Automática en cada bloque: `typecheck`, `lint`, `test`, `build` y `prettier --check`.

| Criterios | Cómo se verifican |
| --- | --- |
| 1 | Test de `loadEnv` (faltan las variables; el mensaje no lleva valores). |
| 2, 3, 5 (IGDB) | Tests del adaptador con un `fetch` falso: token pedido una vez y reutilizado; renovación tras caducar y ante un `401`, una sola con peticiones simultáneas; texto limpiado y consulta exacta con el filtro de tipos; `429`/`5xx`/timeout → `ProviderUnavailableError`; cola de 4/s y 8 abiertas (con temporizadores simulados). |
| 4, 5, 6 | Tests de rutas con el proveedor falso: `invalid`, `rate_limited` (límite real), `provider_unavailable` 503 sin detalles, el resto de rutas funcionando con el proveedor caído y respuestas sin el token ni el secreto. |
| 7–12 | Tests de rutas y de servicio (añadir, duplicado, choque simultáneo, títulos repetidos según RF-13) y de vista (`CatalogSearch`: resultados, anuncio, espera, respuesta vieja descartada, botón que cambia). |
| 13–17 | Tests de vista de `CatalogGamePage`/`GameSheet` (bloques presentes y ausentes, redirección con `replace`, vuelta con la búsqueda, enlaces externos, `lang="en"`, etiquetas en los dos idiomas) y de `lib/gameTags`, `lib/format` y `collectionView`. |
| 18 | Test de servicio de la API: copia de más de 7 días actualizada, copia reciente sin llamar al proveedor y fallo sin error. |
| 19–21 | Los tests de la 006 y la 005 adaptados ("Quitar de mi colección"), el juego quitado que vuelve a salir como "Añadir" y el estado vacío. |
| 22–26 | Tests de `GameSearchCombobox` (grupos, catálogo caído) y de `useBookEditing`/`JournalBook.writing` (nota "se añadirá", guardar crea juego + entrada, cancelar no añade, un fallo no deja nada), más un test de servicio de la API para `createEntryFromCatalog` (atómico y con `duplicate_entry`). |
| 27 | Test de `toGame` con documentos antiguos y test de rutas con un juego antiguo insertado a mano. |
| 28 | Test de la semilla. |
| 29 | Test de `AppLayout` (landmark `contentinfo` y enlace). |
| Contrato | Test de contrato: buscar, abrir la ficha, añadir, duplicado, entrada desde el catálogo y catálogo caído, con los servicios HTTP de la web contra la API con el proveedor falso. |
| 30 y manual | Checklist en `tasks.md`: prueba con la clave real (buscar "hollow", "doom", "resident evil 4"; añadir; ficha completa; tiendas; Diario), teclado, lector de pantalla en la búsqueda y el combobox, 360/768/1280 px, portadas verticales en las tarjetas y modo inglés. Lo comprueba el usuario. |
| 31 | Comandos finales. |

## 8. Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Los valores de `game_types`/`website_types`/`date_formats` o los `slug` no coinciden con lo previsto | Tarea inicial con la clave real que los consulta y los fija con un test; filtro por nombre y tiendas por dominio. |
| La documentación de IGDB cambia (ya hay campos obsoletos) | Las consultas están en `queries.ts` con tests de su texto; solo se usan campos no obsoletos. |
| El límite de 4/s se queda corto con varias pestañas o jugadores | Cola en el adaptador, límite por jugador y espera en la web; si aparecen `429`, caché en memoria (§4). |
| La clave de Twitch no está disponible al implementar | Todo se construye y prueba con el proveedor falso; solo la tarea de valores reales y la prueba manual necesitan la clave. |
| Las portadas verticales se ven mal en las tarjetas cuadradas | `object-cover` arriba; el usuario lo revisa y, si hace falta, se cambia la proporción en una tarea aparte. |
| Cambiar la forma de `Game` rompe muchos tests de la web | Se cambia en un bloque propio (contratos + mock + adaptaciones), antes de las vistas nuevas. |
| Documentos antiguos con géneros en texto | `toGame` tolerante, con test; el filtro de género trabaja con claves. |
| Condiciones de IGDB (no comercial) | Atribución en el pie y nota en el ADR-005; si el proyecto pasa a ser comercial, hay que pedir el acuerdo. |
| Tamaño de la ficha (capturas, similares) | Solo se carga en la ficha; las imágenes usan `loading="lazy"` y el tamaño justo. |

## Cambio 1 tras la prueba con IGDB real (RF-3, RF-14, RF-20, RF-27)

- `igdb/queries.ts`: la búsqueda pide hasta 500 coincidencias (máximo de IGDB) con `total_rating_count` y `platforms.id`; búsqueda y ficha añaden `first_release_date <= ahora`.
- `igdb/mapping.ts`: `isVideoGame` (al menos una plataforma que no esté en la lista de juguetes y discos; ids de IGDB 238, 239, 377, 411–414, 439, 475, 479 y 486); `toSearchHits` filtra y se queda con los 20 con más valoraciones, conservando el orden de parecido; la ficha de algo que no es videojuego no existe; un similar así queda sin enlace.
- Contrato: `CatalogSearchHit` gana `releaseDate` (día ISO). La API sigue respondiendo por parecido.
- Web: `lib/catalogSearch.ts` ordena por fecha (`newestFirst`) y lo usa solo `CatalogSearch` (Colección). El mock da fechas a sus juegos.
- Descartado: un parámetro de orden en la API (la web ya tiene los 20 resultados).

## Cambio 2: la ficha del juego (RF-28 a RF-30)

Solo cambia la web; no cambian la API, los contratos ni las copias guardadas.

- `GameSheet`: portada y datos con *container queries* (lado a lado desde 44rem) y datos en rejilla de dos columnas desde 24rem; similares recortados a 6 al pintar.
- `components/ScreenshotGallery.tsx`: miniaturas como botones y un `<dialog>` modal con anterior, siguiente y cerrar; la imagen ampliada usa el tamaño `t_1080p` de IGDB.
- `components/TrailerList.tsx`: enlace externo con la miniatura `mqdefault` de `i.ytimg.com` (`referrerPolicy="no-referrer"`).
- Textos nuevos en `es.ts` y `en.ts`.
- Descartado: incrustar el vídeo (fuera de alcance) y una librería de galería (dependencia innecesaria).
