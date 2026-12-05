# Modelo de datos — Game Journal

Modelo **conceptual**. Se expresa como tipos TypeScript en `packages/contracts` (desde la 009, inferidos de esquemas de Zod). Desde la 009 la API lo guarda en MongoDB y, desde la 010, la web lo lee y lo escribe a través de ella. En las fases 1 y 2 lo guardaba el servicio mock en `localStorage` (ADR-002); ese mock sigue existiendo solo para los tests, y lo que guardó en el navegador no se migra.

## Relaciones

```
User 1 ──── N JournalEntry N ──── 1 Game
User 1 ──── 0..1 UserTasteProfile   (futuro)
JournalEntry 1 ──── 0..1 Bookmark   (feature 007)
```

Restricción: **una única `JournalEntry` por par (`userId`, `gameId`)**, editable.

## User

| Campo | Tipo | Notas |
|---|---|---|
| id | string | |
| email | string | Feature 011: normalizado y único; solo lo ve el propio usuario |
| displayName | string | |
| avatarUrl? | string | |
| preferences | `UserPreferences` | Preferencias del usuario (feature 008): `locale?: Locale` (`es` \| `en`). Ausente = no ha elegido idioma y la app sigue al navegador |
| createdAt | ISO date | |

## Game

Es un juego **de la colección de un jugador** (feature 012, ADR-005). Esto es lo que necesitan las listas (Colección, Diario); la ficha añade `details`.

| Campo | Tipo | Notas |
|---|---|---|
| id | string | Identificador interno |
| title | string | |
| source | `GameSource` | `igdb` (añadido del catálogo) o `custom` (creado escribiendo su título). No se guarda: es `igdb` si hay `igdbId` |
| igdbId? | number | Id del juego en IGDB |
| coverUrl? | string | Imagen de IGDB (`https://images.igdb.com/…`); placeholder local en el mock |
| platforms | string[] | Nombres propios; no se traducen |
| genres | `GameTag[]` | `GameTag = { slug?, name }`. `slug` solo en juegos de IGDB: se traduce en la web; sin traducción, `name` |
| releaseYear? | number | Para las tarjetas y el orden |

### GameWithDetails

`Game & { details: GameDetails }`: lo que devuelve `GET /games/:id`.

| Campo de `GameDetails` | Tipo | Notas |
|---|---|---|
| releaseDate? | `{ date, precision }` | `date` en `YYYY-MM-DD`; `precision`: `day`, `month`, `quarter` o `year`. Sin fecha = "Por anunciar" |
| summary? / storyline? | string | En inglés (idioma del catálogo); se muestran tal cual |
| themes / gameModes | `GameTag[]` | Temas y modos de juego |
| developers / publishers | string[] | |
| franchise? | string | Serie o franquicia |
| ratings | `{ critics?, players? }` | Cada una `{ score, count }` |
| ageRatings | `{ organization, rating }[]` | PEGI, ESRB… |
| timeToBeat? | `{ hastily?, normally?, completely? }` | En segundos |
| screenshots | string[] | URLs de IGDB, hasta 6 |
| videos | `{ name, youtubeId }[]` | Tráileres, como enlaces (la web pide su miniatura a `i.ytimg.com`) |
| stores | `{ store, url }[]` | Web oficial y tiendas (`https:`) |
| dlcs / expansions / similarGames | `CatalogRef[]` | `{ igdbId, title, coverUrl?, hasPage }`; sin `hasPage` se muestra sin enlace |

Un juego **propio** tiene `platforms`, `genres` y las listas de `details` vacías (salvo lo que traiga de antes de la 012).

### Catálogo frente a colección (feature 012)

- El **catálogo** es el de IGDB: se busca y se consulta, no se guarda. Sus formas son `CatalogSearchHit` (resultado de búsqueda) y `CatalogGame` (ficha), las dos con `collectionGameId?` si el jugador ya lo tiene. Un resultado de búsqueda lleva además `releaseDate?` (`YYYY-MM-DD`), con el que la Colección ordena del más reciente al más antiguo.
- La **colección** son los juegos del jugador. Al añadir uno del catálogo se guarda una **copia** de sus datos (`details`, con la fecha de la copia, interna de la API), que se actualiza al abrir su ficha si tiene más de 7 días.
- Tener un juego en la colección y tener su entrada en el diario son cosas distintas: añadirlo desde la Colección no crea entrada; elegir un juego del catálogo al escribir una entrada lo añade y crea la entrada en la misma operación.
- Solo se pueden añadir juegos principales (con remakes, remasterizaciones y juegos ampliados); DLC y expansiones son información de la ficha. El catálogo solo ofrece videojuegos ya publicados: se descartan juguetes y discos que IGDB lista como juegos, y una búsqueda responde los 20 más conocidos (RF-27).
- **Unicidad en la colección:** los juegos de IGDB, por `igdbId` (dos juegos distintos pueden compartir título); los propios, por título entre los propios. Un juego propio puede llamarse igual que uno de IGDB.
- "Eliminar un juego" es **quitarlo de mi colección** (junto con su entrada y su marcapáginas, con deshacer). El juego sigue en el catálogo.
- Los juegos guardados antes de la 012 se leen tal cual como propios, sin migración: sus géneros en texto son `{ name }` y su `developer`/`description` pasan a `details`.

Cambios de la feature 009 (API con MongoDB; ADR-003): cada `Game` pertenece a un usuario. La base de datos guarda su `userId`, pero el tipo `Game` de `contracts` no cambia: el frontend no lo ve. Los campos de persistencia (`normalizedTitle`, `deletedAt` y la marca de "eliminado con su juego") son internos de la API y no aparecen en las respuestas. Los juegos y entradas eliminados se guardan con `deletedAt` y se borran definitivamente a los 7 días. Los marcapáginas se borran del todo.

## JournalEntry

| Campo | Tipo | Notas |
|---|---|---|
| id | string | |
| userId | string | |
| gameId | string | |
| status | `GameStatus` | `playing`, `completed`, `backlog`, `abandoned`, `on_hold` (alineado con el PRD) |
| rating? | 1–5 | Entero |
| review? | string | Texto descriptivo del usuario; primera página del libro del diario |
| loggedAt | ISO date | Fecha de registro |
| startedAt? | ISO date | |
| completedAt? | ISO date | Coherente con `startedAt` |
| playtimeMinutes? | number | ≥ 0 |
| likedText? | string | Texto libre: qué te gustó. Vacío o ausente = sin texto |
| dislikedText? | string | Texto libre: qué no te gustó. Vacío o ausente = sin texto |
| categoryRatings? | `CategoryRatings` | `Partial<Record<RatingCategory, 1–5>>`; categorías: `gameplay`, `story`, `music`, `graphics`. Cada una es opcional |
| suggestedGames? | string[] | Títulos de juegos que podrían gustar. En la fase 1 son datos de prueba; las recomendaciones reales llegan en la fase 4 |
| captures | `EntryCapture[]` | Feature 013: las capturas de la entrada, en orden, como mucho 3. Sustituye a `images` |

Invariantes: `rating` y cada valor de `categoryRatings` ∈ {1..5}; `completedAt ≥ startedAt`; `playtimeMinutes ≥ 0`.

Cambio de la feature 002: `likedAspects`/`dislikedAspects` (listas de cadenas) se sustituyen por `likedText`/`dislikedText` (texto libre).

Cambios de la feature 003 (sin campos nuevos): las entradas se crean y editan desde el libro. `loggedAt` es el momento del guardado y no cambia al editar. `startedAt` y `completedAt` son días (medianoche UTC) que no pueden ser futuros; `playtimeMinutes` se guarda como minutos totales. Un juego creado por el usuario es un `Game` con `platforms` y `genres` vacíos y sin `coverUrl`. El servicio hace cumplir la unicidad (`userId`, `gameId`). En la fase de frontend se guardan en `localStorage` (ADR-002).

Cambios de la feature 005 (sin campos nuevos): se pueden **eliminar** entradas y juegos, y deshacerlo durante unos segundos. Eliminar una entrada **no** toca su juego, que vuelve a ser un juego "sin entrada". Eliminar un juego, de ejemplo o propio, **elimina también su entrada** como una sola operación (una entrada no sobrevive a su juego). Deshacer devuelve lo eliminado tal cual, con el mismo `id` y la misma `loggedAt`; el servicio lo rechaza si ya hay otra entrada para el juego (`duplicate_entry`) o si ya existe un juego con el mismo título (`duplicate_game`). En el mock, la instantánea guardada gana un campo opcional `removedGameIds` (los juegos de ejemplo eliminados) y lo eliminado que aún se puede deshacer vive solo en memoria (ADR-002). Desde la 012, "eliminar un juego" es "quitarlo de mi colección".

## JournalEntryInput

Lo que el usuario escribe al crear o editar una entrada; el servicio añade `id`, `userId`, `loggedAt` y las `captures`. Vive en `packages/contracts` junto a `JournalEntry`.

| Campo | Tipo | Notas |
|---|---|---|
| gameId | string | Obligatorio. No se puede cambiar al editar |
| status | `GameStatus` | Obligatorio |
| rating? | 1–5 | Entero |
| review? / likedText? / dislikedText? | string | Texto libre |
| categoryRatings? | `CategoryRatings` | Cada categoría es opcional |
| startedAt? / completedAt? | ISO date | Día a medianoche UTC; sin fechas futuras; `completedAt ≥ startedAt` |
| playtimeMinutes? | number | Entero ≥ 0, en minutos totales |
| captureIds? | string[] | Feature 013: la lista **completa y ordenada** de capturas, como mucho 3 y sin repetidos. Ausente al crear = sin capturas; ausente al editar = no cambian |

El servicio valida estas reglas y rechaza con un error identificable un valor que las incumpla o una segunda entrada para el mismo juego. Desde la feature 009, estas reglas son esquemas de Zod en `contracts`, junto con `normalizeTitle`, `TITLE_MAX` (120) y `TEXT_MAX` (2000). La API aplica además dos reglas que antes solo comprobaba el formulario: `review`, `likedText` y `dislikedText` tienen como mucho 2000 caracteres, y `startedAt`/`completedAt` no pueden ser días futuros (con un día de margen por las zonas horarias).

Cambio de la feature 008: `User` gana `preferences` con el idioma de la interfaz (`locale?`). Se lee y se guarda a través de `UserService`; restaurar los datos de ejemplo la conserva.

Desde la 012, al escribir una entrada con un juego del catálogo que no está en la colección, la web envía `igdbId` en lugar de `gameId` (`POST /entries/from-catalog`): la API añade el juego y crea la entrada en una sola operación.

## Capturas (feature 013, ADR-006)

**`EntryCapture`** (en `contracts`): lo que la web recibe.

| Campo | Tipo | Notas |
|---|---|---|
| id | string | |
| url | string | Versión grande, para el visor; URL firmada |
| thumbUrl | string | Versión para el marco del libro; URL firmada |

**`Capture`** (interna de la API, no está en `contracts`):

| Campo | Tipo | Notas |
|---|---|---|
| id | string | Es `EntryCapture.id` |
| userId | string | Solo su dueño puede usarla |
| publicId | string | Identificador en el almacenamiento; nunca sale de la API |
| width / height / bytes | number | De la imagen guardada |
| entryId | string \| null | `null` = **suelta** (subida y aún sin guardar, o quitada) |
| createdAt | ISO date | |

La entrada guarda además `captures: [{ captureId, publicId }]`, en orden, para leerse en una sola consulta; las URLs se firman al responder.

Reglas: como mucho **3** por entrada (`CAPTURE_LIMIT`). Una captura es de una sola entrada. Eliminar una entrada (o su juego) y deshacerlo conserva sus capturas. La API borra del almacenamiento, al arrancar y cada hora, las sueltas de más de 24 horas y las de entradas que ya no existen. Los documentos anteriores con `images` se leen sin capturas (no hay datos de producción).

## Respaldo (feature 014)

No es una entidad guardada: es el **archivo** que el jugador descarga y puede volver a subir. Su esquema (`BackupFile`) vive en `contracts`, con una versión para poder leer los respaldos antiguos.

| Parte | Contenido |
|---|---|
| Cabecera | Identificador de respaldo de Game Journal, `version` del formato y fecha en que se hizo |
| Juegos | Los de la colección, con lo que muestra la Colección (`title`, `igdbId?`, `coverUrl?`, `platforms`, `genres`, `releaseYear?`) y una clave propia del archivo, a la que remiten entradas y marcapáginas |
| Entradas | Todos los campos de `JournalEntry` salvo `id`, `userId`, `gameId` (sustituido por la clave del juego) y `captures`; `loggedAt` es el original |
| Marcapáginas | `style` y `color`, de la entrada de un juego del archivo |

No lleva ids de la base de datos, email, nombre, idioma, capturas, sesiones ni nada eliminado. Restaurar **solo añade**: un juego se reconoce por `igdbId` o, si es propio, por título (`normalizeTitle`); una entrada se omite si su juego ya tiene una; los marcapáginas solo acompañan a entradas añadidas y respetan `BOOKMARK_LIMIT`. Todo en una transacción. La forma exacta la fija el plan de la 014.

## Bookmark (feature 007)

Marcapáginas que el usuario pone en una entrada desde el índice del libro. Vive en `packages/contracts` (`bookmark.ts`).

| Campo | Tipo | Notas |
|---|---|---|
| entryId | string | La entrada marcada; es la clave: **como mucho un marcapáginas por entrada** (no hay `id` propio) |
| userId | string | |
| style | `BookmarkStyle` | `ribbon` (cinta de tela), `tab` (pestaña de papel), `washi` (washi tape) |
| color | `BookmarkColor` | `sage`, `rose`, `orange`, `blue`, `gold`, `cocoa` (tonos `*-deep` / `cocoa-soft` de la paleta, contraste AA con texto `paper`) |
| createdAt | ISO date | |

Invariantes: como máximo **8** marcapáginas a la vez (`BOOKMARK_LIMIT`, en contracts); la entrada tiene que existir. El servicio lo hace cumplir con errores identificables. Su orden no se guarda: siguen siempre el orden del libro (cronológico). Eliminar una entrada, o un juego con entrada, quita su marcapáginas en la misma operación, y deshacer la eliminación **no** lo devuelve. En el mock se guardan en un campo opcional de la instantánea (ADR-002).

## Autenticación (feature 011, ADR-004)

`User` gana `email` (string, normalizado: sin espacios a los lados y en minúsculas; único). Solo lo recibe el propio usuario. La API guarda además, sin exponerlo nunca, `passwordHash` (Argon2id).

Nueva entidad interna de la API, **`Session`** (no está en `contracts`):

| Campo | Tipo | Notas |
|---|---|---|
| id | string | Va en el claim `sid` del access token |
| userId | string | |
| refreshTokenHash | string | Hash del refresh token vigente; nunca el valor |
| previousTokenHash? | string | El anterior, aceptado durante un margen breve tras rotar (pestañas simultáneas) |
| rotatedAt? | ISO date | Cuándo se rotó por última vez; marca el margen de 30 s en que el token anterior aún se acepta |
| expiresAt | ISO date | 7 días desde la última renovación; índice TTL |
| createdAt | ISO date | |

`User 1 ──── N Session`. Cerrar sesión borra la sesión; cerrar todas o cambiar la contraseña borra las del usuario (salvo la actual al cambiar la contraseña). Las reglas de unicidad (título de juego, una entrada por juego, 8 marcapáginas) son **por usuario**. Desaparece el usuario por defecto.

## UserTasteProfile (futuro, no implementar)

Preferencias calculadas del usuario (géneros, aspectos valorados, etc.) derivadas de sus entradas. Se define en la fase 4.

## Decidido en la 012

- **Qué es "My Collection":** los juegos que el jugador añade (del catálogo o por título), tengan o no entrada (ver "Catálogo frente a colección"). Una cuenta nueva empieza vacía e invita a buscar.
- **Idioma de los datos de los juegos:** géneros, temas y modos de los juegos de IGDB se guardan con su `slug` y se traducen en la web; plataformas, compañías y franquicias no se traducen; la descripción se muestra en inglés. La traducción automática y las descripciones en español (p. ej. desde la tienda de Steam) quedan para otra feature.
