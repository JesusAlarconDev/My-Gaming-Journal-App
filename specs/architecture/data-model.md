# Modelo de datos — Game Journal

Modelo **conceptual**. En la fase 1 se expresa como tipos TypeScript en `packages/contracts`. No hay base de datos todavía (MongoDB llega en la fase 3); mientras tanto el servicio mock guarda en `localStorage` lo que el usuario crea y edita (ver ADR-002).

## Relaciones

```
User 1 ──── N JournalEntry N ──── 1 Game
User 1 ──── 0..1 UserTasteProfile   (futuro)
```

Restricción: **una única `JournalEntry` por par (`userId`, `gameId`)**, editable.

## User

| Campo | Tipo | Notas |
|---|---|---|
| id | string | |
| displayName | string | |
| avatarUrl? | string | |
| preferences | objeto | Preferencias básicas (por definir en spec de Profile) |
| createdAt | ISO date | |

## Game

| Campo | Tipo | Notas |
|---|---|---|
| id | string | Identificador interno |
| title | string | |
| coverUrl? | string | Placeholder local en mock |
| platforms | string[] | |
| genres | string[] | |
| releaseYear? | number | |
| externalId? / source? | string | Reservado para proveedor externo (pendiente) |

Los campos exactos de `Game` se refinarán al elegir proveedor.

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

El servicio valida estas reglas y rechaza con un error identificable un valor que las incumpla o una segunda entrada para el mismo juego.

## UserTasteProfile (futuro, no implementar)

Preferencias calculadas del usuario (géneros, aspectos valorados, etc.) derivadas de sus entradas. Se define en la fase 4.

## Pendiente de confirmar

- Qué significa "My Collection" respecto al Journal (¿juegos con entrada? ¿incluye juegos sin jugar?). La 004 cerró la **navegación** entre ambos (desde una tarjeta se escribe o se abre la entrada) sin cambiar el modelo, pero el contenido de la Colección (todo el catálogo, con o sin entrada) sigue siendo provisional hasta elegir el proveedor externo de juegos.
