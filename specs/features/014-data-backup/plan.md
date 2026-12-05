# 014 — Respaldo de los datos · Plan

- **Estado:** Aprobado
- **Spec:** `spec.md` (Aprobada)

## 1. Enfoque

El respaldo es un **formato de archivo** definido en `packages/contracts` (tipos y esquema de Zod con versión). Las dos mitades se construyen distinto:

- **Descargar se hace en la web**, con los servicios que ya existen (`listGames`, `listEntries`, `listBookmarks`): una función pura (`lib/backup.ts`) convierte esos datos en el archivo y el navegador lo descarga. No hace falta ninguna ruta nueva en la API, y lo que la web ya recibe es exactamente lo que el respaldo necesita.
- **Restaurar se hace en la API**, en una sola operación nueva (`POST /api/v1/backup/restore`): valida el archivo entero con el esquema de `contracts`, decide qué falta y lo escribe todo en una transacción, conservando la `loggedAt` original. Responde un resumen.

Orden de construcción (de abajo arriba):

1. **Contratos:** formato del respaldo, esquema, límites y el tipo del resumen.
2. **API:** servicio de restauración, ruta con su propio límite de tamaño y de peticiones.
3. **Web, datos:** `BackupService` (HTTP y mock), `lib/backup.ts` (crear el archivo y leer el elegido), descarga en el navegador y el hook.
4. **Web, interfaz:** sección "Tus datos" del Perfil y textos.
5. **Contrato y verificación:** descargar con los servicios de la web y restaurar en otra cuenta, contra la API real; revisión visual del usuario.

## 2. El formato (versión 1)

```jsonc
{
  "format": "game-journal-backup",       // lo identifica
  "version": 1,                          // BACKUP_VERSION
  "exportedAt": "2026-12-04T18:30:00.000Z",
  "games": [
    { "ref": "g1", "title": "Hollow Knight", "igdbId": 14593,
      "coverUrl": "https://images.igdb.com/…", "platforms": ["PC"],
      "genres": [{ "slug": "platform", "name": "Platform" }], "releaseYear": 2017 },
    { "ref": "g2", "title": "Mi juego raro", "platforms": [], "genres": [] }
  ],
  "entries": [
    { "game": "g1", "status": "completed", "rating": 5, "review": "…",
      "likedText": "…", "dislikedText": "…", "categoryRatings": { "music": 5 },
      "startedAt": "…", "completedAt": "…", "playtimeMinutes": 2400,
      "loggedAt": "2026-10-28T21:00:00.000Z" }
  ],
  "bookmarks": [{ "game": "g1", "style": "ribbon", "color": "sage" }]
}
```

- **`ref`** es una clave del propio archivo (`g1`, `g2`…), no un id de la base: así el archivo no revela ids internos (RF-3) y sirve en cualquier cuenta (RF-12). Como hay una entrada por juego, entradas y marcapáginas remiten al **juego** (`game`).
- Los juegos llevan lo que muestra la Colección (RF-2, decisión P-3), sin la ficha (`details`). Las entradas llevan todo lo que escribe el jugador y la `loggedAt`; no llevan `id`, `userId`, `captures` ni `suggestedGames` (datos de prueba de la fase 1, que la app ya no rellena).
- Se escribe con sangría de 2 espacios (legible, RF-4).

**Reglas del esquema** (`backupFileSchema`), además de las de cada campo:

| Parte | Reglas |
| --- | --- |
| Cabecera | `format` exacto; `version` entero ≥ 1 y ≤ `BACKUP_VERSION` (si es mayor: "de una versión más nueva"); `exportedAt` fecha ISO |
| Juegos | ≤ 5000; `ref` de 1 a 20 caracteres, sin repetir; propio: título con `cleanTitle` y ≤ `TITLE_MAX`; del catálogo: `igdbId` sin repetir y título ≤ 300 (algunos títulos de IGDB pasan de 120); `coverUrl` solo en juegos del catálogo y solo `https://images.igdb.com/`; `platforms` y `genres` ≤ 100 elementos de ≤ 200 caracteres; dos juegos propios no pueden compartir `normalizeTitle` |
| Entradas | ≤ 5000; `game` existe en el archivo y no se repite; los mismos campos y reglas que al escribir una entrada (se reutiliza la forma de `journalEntryFieldsSchema` sin `captureIds`, con `checkDates`); `loggedAt` fecha ISO no posterior a mañana |
| Marcapáginas | ≤ `BOOKMARK_LIMIT`; `game` con entrada en el archivo y sin repetir; estilo y color válidos |

El archivo entero pesa como mucho **`BACKUP_MAX_BYTES` = 5 MB** (un diario de 500 entradas con todos los textos llenos ocupa unos 3 MB).

## 3. Cambios por área

### 3.1 Contratos (`packages/contracts`)

- `backup.ts`: `BACKUP_FORMAT`, `BACKUP_VERSION = 1`, `BACKUP_MAX_BYTES`, tipos `BackupFile`, `BackupGame`, `BackupEntry`, `BackupBookmark` (inferidos) y `RestoreSummary`:

  ```ts
  RestoreSummary = {
    games: { added: number; existing: number };
    entries: { added: number; skipped: number };            // skipped: su juego ya tenía entrada
    bookmarks: { added: number; skipped: number; noRoom: number }; // skipped: su entrada se omitió
  }
  ```

- `schemas/backup.ts`: `backupFileSchema` con las reglas de §2 (`superRefine` para las referencias). `schemas/journal-entry.ts` exporta la forma de lo escrito y `checkDates` para reutilizarlos, sin cambiar los esquemas existentes.
- Tests de esquema: un respaldo válido, cada regla de la tabla rota por separado, versión futura y tipos (`expectTypeOf`).

### 3.2 API (`apps/api`)

- `services/backup.service.ts` — `restoreBackup(userId, file: BackupFile): Promise<RestoreSummary>`, dentro de `inTransaction`:
  1. Lee los juegos **vivos** del jugador (`igdbId` y `normalizedTitle` de los propios) y empareja cada juego del archivo: del catálogo por `igdbId`, propio por título normalizado entre los propios (RF-8, las mismas reglas que los índices únicos).
  2. Inserta los que faltan (`insertMany`) con los datos del archivo, `normalizedTitle` y **sin** `details` ni `catalogFetchedAt`: al abrir su ficha, `getGame` la pide a IGDB porque la copia no tiene fecha (comprobado en `games.service.ts`, `refreshed`).
  3. Lee las entradas vivas de los juegos emparejados; las del archivo cuyo juego ya tiene una se omiten, el resto se inserta con su `loggedAt` y `captures: []`.
  4. Cuenta los marcapáginas del jugador e inserta, en el orden del archivo, los de entradas añadidas mientras quepan (`BOOKMARK_LIMIT`).
  5. Responde el resumen. Lo eliminado no cuenta como existente (las consultas filtran `deletedAt: null`, P-6).

  Si dos restauraciones coinciden, la transacción que llega después choca (conflicto de escritura) y el driver la repite; al repetirla ya ve lo añadido y lo omite (RF-11, caso límite de dos pestañas).
- `controllers/backup.controller.ts` y `routes/backup.routes.ts`: `POST /backup/restore`, detrás de `authenticate` y de un límite nuevo `backup` (Suposición: 10 por hora y jugador; `TEST_RATE_LIMITS` lo sube), con `validateBody(backupFileSchema)`. Responde `200` con el resumen.
- **Tamaño del cuerpo:** `createApp` monta `express.json({ limit: BACKUP_MAX_BYTES })` en `/api/v1/backup` **antes** del lector global de 100 kB. El lector de Express no vuelve a leer un cuerpo ya leído, así que el global se salta esa ruta. Pasar de 5 MB ya se traduce hoy a `invalid` con estado 413 (`errorHandler`).
- Sin códigos de error nuevos: un archivo inválido es `invalid` con `details` (campo y motivo), como cualquier cuerpo.

### 3.3 Web (`apps/web`)

**Servicios.** `BackupService { restore(file: unknown): Promise<RestoreSummary> }` en `services/types.ts` y `Services.backup`. HTTP: `POST /backup/restore` (cuerpo JSON). Mock (solo tests): aplica el mismo esquema y las mismas reglas sobre su instantánea, incluida la `loggedAt` original. El mock no entra en el bundle, así que importar el esquema ahí no añade Zod a la app (se comprueba con el tamaño del build).

**Lógica pura** (`lib/backup.ts`):

- `buildBackup(games, entries, bookmarks, now): BackupFile`: solo juegos de la colección; `ref` en el orden de la Colección; entradas y marcapáginas por juego; sin `captures` ni ids.
- `backupFileName(date, locale)`: `game-journal-respaldo-2026-12-04.json` / `game-journal-backup-…` (texto en i18n, fecha local).
- `readBackupFile(text, size)`: comprobaciones baratas antes de enviarlo, para dar el mensaje exacto (RF-7): tamaño (`too_large`), JSON (`not_json`), `format` (`not_backup`) y `version` (`too_new`). Todo lo demás lo comprueba la API.
- `restoreSummaryLines(summary)`: qué decir en el resumen (solo las cifras que no son cero).

**Descarga** (`lib/downloadFile.ts`): `Blob` + `URL.createObjectURL` + un enlace con `download` que se pulsa y se retira; la URL se libera después. Va en `lib/` porque toca el DOM pero no los datos.

**Hook** `hooks/useBackup.ts`: `download()` (pide juegos, entradas y marcapáginas, crea el archivo y lo descarga; estado `idle | working | error`) y la restauración (`choose(file)` → lee y comprueba → pide confirmar → `restore()` → resumen o error). Tras restaurar llama a `onRestored`, con el que el Perfil recarga sus estadísticas (`useLibrary().reload`). Las demás vistas cargan al montarse, así que ya ven lo añadido (RF-13).

**Componentes.** `features/profile/DataSection.tsx`, en el Perfil entre el idioma y la cuenta, con el estilo de las demás secciones:

- `h2` "Tus datos", qué incluye el respaldo y, destacado con un icono, "Las capturas no se guardan en el respaldo" (RF-1), más la nota de privacidad.
- "Descargar respaldo" (`Button`, `aria-disabled` mientras trabaja) y "Restaurar desde un archivo" (`Button` que abre un `input type="file"` oculto con `accept=".json,application/json"`, como en `EditCaptures`).
- `ConfirmDialog` (`busy` mientras restaura) con el nombre del archivo y "solo se añadirá lo que falte" (RF-6). Al cerrarlo, el foco vuelve al botón.
- Una región `aria-live` siempre montada con el resumen (lista de cifras y el recordatorio de las capturas) o el error.

**Textos** (`es.ts` y `en.ts`, `profile.data.*`): título, explicación, aviso de capturas, privacidad, botones, confirmación, nombre del archivo, resumen y los errores (`too_large`, `not_json`, `not_backup`, `too_new`, archivo inválido, sin conexión, demasiados intentos, error del servidor).

## 4. Decisiones técnicas

| Decisión | Justificación | Alternativa descartada |
| --- | --- | --- |
| Crear el respaldo en la web con los servicios existentes | Sin rutas nuevas; la web ya recibe exactamente esos datos; la descarga necesita igualmente un `Blob` en el navegador (el token vive en memoria, un enlace directo no iría autenticado) | `GET /backup` en la API (otra ruta, otro límite y el mismo trabajo en la web para descargar) |
| Restaurar en la API, en una transacción | Conserva la `loggedAt` original, aplica todo o nada (RF-9) y una sola petición | Restaurar desde la web con las operaciones de siempre (cientos de peticiones, fecha de hoy, sin transacción) |
| Claves propias del archivo (`ref`) | No expone ids internos; restaurar no depende de la cuenta de origen | Ids de MongoDB (filtran datos internos y no sirven en otra cuenta) |
| Esquema en `contracts` con versión | La misma regla para la API, el mock y el test de contrato; leer respaldos antiguos en el futuro | Validación a mano en la API |
| Comprobaciones baratas en la web y completas en la API | Mensajes exactos sin meter Zod en el bundle; la API sigue siendo la autoridad | Validar todo en la web (Zod en el bundle) |
| Lector JSON de 5 MB solo en esa ruta | El resto de la API sigue con 100 kB | Subir el límite global |
| Juegos del catálogo sin ficha al restaurar | No depende de IGDB (P-3); la ficha se completa sola al abrirla | Pedir cada ficha a IGDB al restaurar (lento, falla si IGDB cae) |
| Sin códigos de error nuevos | Un archivo malo es un cuerpo inválido; los casos con mensaje propio los detecta la web antes | `invalid_backup`, `backup_too_new` |

## 5. Dependencias nuevas

Ninguna. La descarga usa `Blob` y `URL.createObjectURL`; la lectura, `File.text()` y `JSON.parse`; la API, `express.json` y lo que ya tiene.

## 6. Impacto en documentos base

- **`data-model.md`:** la sección "Respaldo (feature 014)" (añadida al aprobar la spec) se completa con el formato de §2 al cerrar el bloque de contratos.
- **`architecture.md`:** decisión 14 (respaldo: archivo creado en la web, restauración en la API en una transacción, formato versionado en `contracts`) y la línea de la 014 en §4. Sin dependencias nuevas (§5). No hace falta ADR: no cambia ninguna decisión arquitectónica.
- **PRD:** §5.6 y la tabla de fases ya están (al aprobar la spec); al cerrar, la 014 como hecha.
- **`CLAUDE.md` y README:** la sección "Tus datos", `POST /backup/restore`, el formato y sus reglas.

## 7. Estrategia de verificación

Automática en cada bloque: `typecheck`, `lint`, `test`, `build` (y que el bundle no crezca por Zod) y `prettier --check`.

| Criterios | Cómo se verifican |
| --- | --- |
| 1 | Test de `DataSection`/Perfil: sección, botones y el aviso de capturas. Aspecto: revisión del usuario |
| 2, 3, 4 | Tests de `buildBackup`: cabecera, versión, juegos, entradas con `loggedAt`, marcapáginas; ni `captures`, ni ids, ni email, nombre o idioma; cuenta vacía. Test del hook: el archivo descargado (con `downloadFile` sustituido) pasa `backupFileSchema` |
| 5 | Tests de `DataSection`: elegir un archivo abre la confirmación; cancelar el selector o el diálogo no llama al servicio |
| 6, 7, 9, 10 | Tests de `backup.service`: cuenta vacía → todo igual que el archivo, `loggedAt` original, sin llamar al catálogo falso; cuenta con datos → juegos emparejados por `igdbId` y título, entrada existente conservada, nada modificado ni el idioma; dos veces → nada la segunda; lo eliminado se añade. Test de contrato: descargar en una cuenta y restaurar en otra |
| 8 | Test de servicio: con 7 marcapáginas en la cuenta y 3 en el archivo, se añade 1 y `noRoom` = 2 |
| 11 | Tests de `readBackupFile` (cada mensaje), del esquema (cada regla) y de la ruta (inválido → `invalid` sin escribir nada; más de 5 MB → 413) |
| 12 | Test de servicio: un fallo forzado a mitad de la transacción deja la cuenta igual; dos restauraciones a la vez no duplican |
| 13 | Test de `DataSection` (resumen) y de vista (`renderApp`: tras restaurar, la Colección muestra el juego) |
| 14 | `isolation.test.ts`: sin sesión → 401; lo restaurado queda en la cuenta de quien restaura, nunca en otra |
| 15 | Tests de `DataSection`: todo por teclado, foco al cerrar la confirmación, región `aria-live`. Lector de pantalla: checklist del usuario |
| 16 | Comandos finales |
| Visual | El usuario revisa la sección a 360, 768 y 1280 px y descarga y restaura un archivo real |

## 8. Riesgos

| Riesgo | Mitigación |
| --- | --- |
| El lector global de 100 kB rechaza el respaldo antes de llegar a la ruta | Lector propio montado antes; test de ruta con un archivo de más de 100 kB y de menos de 5 MB |
| Un respaldo propio no se puede restaurar por una regla demasiado estricta (títulos largos de IGDB, muchas plataformas) | Límites generosos para lo que viene del catálogo; test de ida y vuelta (descargar → restaurar) con los datos del catálogo falso y con títulos de 200 caracteres |
| Un archivo manipulado mete enlaces o textos raros | Esquema completo, portadas solo de IGDB, React escapa los textos, campos desconocidos fuera |
| Una transacción grande (5000 elementos) | `insertMany` por colección; prueba con 500 juegos dentro del tiempo del test |
| Restauraciones simultáneas | Índices únicos y reintento del driver; test con dos a la vez |
| Zod entra en el bundle por error | `lib/backup.ts` solo importa tipos y constantes; se compara el tamaño del build |
| El formato cambia en el futuro | `version` en el archivo; una versión nueva tendrá su esquema y una conversión de las anteriores |
| Un respaldo hecho antes de restaurar capturas confunde | La sección y el resumen dicen que las capturas no se incluyen |
