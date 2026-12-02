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

| Campo | Tipo | Notas |
|---|---|---|
| id | string | Identificador interno |
| title | string | |
| coverUrl? | string | Placeholder local en mock |
| platforms | string[] | |
| genres | string[] | |
| releaseYear? | number | Solo el año; la fecha completa llegará con el proveedor |
| developer? | string | Añadido en la feature 006 (ficha del juego) |
| description? | string | Añadido en la feature 006. Texto en el idioma de los datos, sin traducir |
| externalId? / source? | string | Reservado para proveedor externo (feature 012) |

Los campos exactos de `Game` se refinarán al elegir proveedor.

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
| images | string[] | URLs de capturas (el libro muestra las 3 primeras); el upload queda fuera de alcance |

Invariantes: `rating` y cada valor de `categoryRatings` ∈ {1..5}; `completedAt ≥ startedAt`; `playtimeMinutes ≥ 0`.

Cambio de la feature 002: `likedAspects`/`dislikedAspects` (listas de cadenas) se sustituyen por `likedText`/`dislikedText` (texto libre).

Cambios de la feature 003 (sin campos nuevos): las entradas se crean y editan desde el libro. `loggedAt` es el momento del guardado y no cambia al editar. `startedAt` y `completedAt` son días (medianoche UTC) que no pueden ser futuros; `playtimeMinutes` se guarda como minutos totales. Un juego creado por el usuario es un `Game` con `platforms` y `genres` vacíos y sin `coverUrl`. El servicio hace cumplir la unicidad (`userId`, `gameId`). En la fase de frontend se guardan en `localStorage` (ADR-002).

Cambios de la feature 005 (sin campos nuevos): se pueden **eliminar** entradas y juegos, y deshacerlo durante unos segundos. Eliminar una entrada **no** toca su juego, que vuelve a ser un juego "sin entrada". Eliminar un juego, de ejemplo o propio, **elimina también su entrada** como una sola operación (una entrada no sobrevive a su juego). Deshacer devuelve lo eliminado tal cual, con el mismo `id` y la misma `loggedAt`; el servicio lo rechaza si ya hay otra entrada para el juego (`duplicate_entry`) o si ya existe un juego con el mismo título (`duplicate_game`). En el mock, la instantánea guardada gana un campo opcional `removedGameIds` (los juegos de ejemplo eliminados) y lo eliminado que aún se puede deshacer vive solo en memoria (ADR-002). Con el proveedor externo de juegos, "eliminar un juego" pasará a significar "quitarlo de mi colección".

## JournalEntryInput

Lo que el usuario escribe al crear o editar una entrada; el servicio añade `id`, `userId`, `loggedAt` e `images`. Vive en `packages/contracts` junto a `JournalEntry`.

| Campo | Tipo | Notas |
|---|---|---|
| gameId | string | Obligatorio. No se puede cambiar al editar |
| status | `GameStatus` | Obligatorio |
| rating? | 1–5 | Entero |
| review? / likedText? / dislikedText? | string | Texto libre |
| categoryRatings? | `CategoryRatings` | Cada categoría es opcional |
| startedAt? / completedAt? | ISO date | Día a medianoche UTC; sin fechas futuras; `completedAt ≥ startedAt` |
| playtimeMinutes? | number | Entero ≥ 0, en minutos totales |

El servicio valida estas reglas y rechaza con un error identificable un valor que las incumpla o una segunda entrada para el mismo juego. Desde la feature 009, estas reglas son esquemas de Zod en `contracts`, junto con `normalizeTitle`, `TITLE_MAX` (120) y `TEXT_MAX` (2000). La API aplica además dos reglas que antes solo comprobaba el formulario: `review`, `likedText` y `dislikedText` tienen como mucho 2000 caracteres, y `startedAt`/`completedAt` no pueden ser días futuros (con un día de margen por las zonas horarias).

Cambio de la feature 008: `User` gana `preferences` con el idioma de la interfaz (`locale?`). Se lee y se guarda a través de `UserService`; restaurar los datos de ejemplo la conserva.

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

## Pendiente de confirmar

- Qué significa "My Collection" respecto al Journal (¿juegos con entrada? ¿incluye juegos sin jugar?). La 004 cerró la **navegación** entre ambos (desde una tarjeta se escribe o se abre la entrada) sin cambiar el modelo, pero el contenido de la Colección (todo el catálogo, con o sin entrada) sigue siendo provisional hasta elegir el proveedor externo de juegos.
  - **Situación desde la 011:** los juegos son de cada jugador (no hay catálogo común). Una cuenta nueva empieza **vacía**: la única forma de crear un juego es escribir una entrada en el Diario y elegir "Añadir «título» como juego nuevo"; la cuenta de demostración tiene juegos porque los carga la semilla. La Colección no tiene "añadir juego".
  - **Propuesta del agente para la 012** (revisión del usuario, 2026-12-01; se decide en esa spec): el **catálogo** viene del proveedor y es común a todos (se busca, no se posee); **mi colección** son los juegos que el jugador añade, buscando en el catálogo ("Añadir a mi colección", que crea su entrada con un estado, p. ej. "Pendiente") o escribiendo una entrada desde el Diario (que lo añade solo); cada juego de la colección tiene su entrada, y lo que hoy es "juego sin entrada" pasa a ser una entrada con estado y sin texto; los juegos que no estén en el catálogo se siguen creando por título. Así una cuenta nueva no está vacía de sentido: la Colección invita a buscar en el catálogo.
- **Idioma de los datos de los juegos** (pendiente de implementar; surge en la 008). La interfaz está en español e inglés, pero los datos de los juegos no se traducen: los géneros, las descripciones y las reseñas de ejemplo se ven en español con la interfaz en inglés. Se decide e implementa en la feature del proveedor externo de juegos, porque cambia `Game`. Propuesta:
  - **Géneros y plataformas** (lista cerrada): guardar un identificador estable (`genres: ['rpg', 'simulation']`) en lugar del nombre, y traducirlo en la interfaz con `t('genre.<id>')` en `es.ts` y `en.ts`, como los estados. Un identificador sin traducción se muestra con el nombre que trae el proveedor. Hay que migrar los datos mock y los juegos guardados en `localStorage`, y el filtro de género de la Colección pasa a trabajar con identificadores.
  - **Descripción y demás texto libre**: viene en el idioma del proveedor. Si el proveedor acepta un idioma (p. ej. la tienda de Steam), se pide en el idioma activo; si no (IGDB y RAWG dan casi siempre solo inglés), se muestra tal cual. La traducción automática queda fuera, como feature aparte si se quiere.
