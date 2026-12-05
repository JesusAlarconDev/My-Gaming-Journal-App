# 014 — Respaldo de los datos · Tasks

- **Estado:** Aprobadas

Leyenda: `[ ]` pendiente · `[x]` completada **y verificada**. No empezar sin aprobación de spec y plan. "CA n" remite a los criterios de aceptación de la spec (§6).

## Bloque A — Documentos base (plan §6)

- [ ] A1. `data-model.md`: completar "Respaldo (feature 014)" con el formato de la versión 1 (plan §2): cabecera, `ref`, campos de juegos, entradas y marcapáginas, reglas del esquema y `RestoreSummary`. _Verif.: revisión del usuario._
- [ ] A2. `architecture.md`: decisión 14 (archivo creado en la web, restauración en la API en una transacción, formato versionado en `contracts`), la línea de la 014 en §4 y "la 014 tampoco añadió dependencias" en §5. _Verif.: revisión del usuario._

## Bloque B — Contratos (plan §2, §3.1)

- [ ] B1. `backup.ts`: `BACKUP_FORMAT`, `BACKUP_VERSION = 1`, `BACKUP_MAX_BYTES` (5 MB), `RestoreSummary`; exportado en `index.ts`. _Verif.: typecheck._
- [ ] B2. `schemas/journal-entry.ts`: exportar la forma de lo escrito y `checkDates` para reutilizarlos, sin cambiar los esquemas existentes. _Verif.: los tests de `journal-entry.test.ts` siguen pasando._
- [ ] B3. `schemas/backup.ts`: `backupFileSchema` (cabecera, juegos, entradas, marcapáginas) con las reglas de campo de plan §2; tipos `BackupFile`, `BackupGame`, `BackupEntry` y `BackupBookmark` inferidos. _Verif.: `backup.test.ts`: un respaldo completo válido, uno vacío válido, tipos con `expectTypeOf`, campos desconocidos fuera; `format` distinto, `version` 0, decimal o mayor que `BACKUP_VERSION`; texto de más de 2000, fecha futura, `completedAt` antes de `startedAt`, `rating` 6, `loggedAt` futura; portada de otro dominio y portada en un juego propio; título propio de 121 y del catálogo de 301; más de 5000 juegos (CA 11)._
- [ ] B4. Reglas entre partes (`superRefine`): `ref` repetido, `igdbId` repetido, dos juegos propios con el mismo `normalizeTitle`, entrada o marcapáginas de un juego que no está, dos entradas del mismo juego, marcapáginas sin entrada o repetido, más de `BOOKMARK_LIMIT` marcapáginas. _Verif.: un test por regla, cada uno con su `path` (CA 11)._

## Bloque C — API (plan §3.2)

- [ ] C1. `services/backup.service.ts` → `restoreBackup(userId, file)` en `inTransaction`: empareja juegos (catálogo por `igdbId`, propios por título normalizado entre los propios, solo vivos), inserta los que faltan con `normalizedTitle` y sin `details` ni `catalogFetchedAt`, omite las entradas de juegos que ya tienen una, inserta las demás con su `loggedAt` y `captures: []`, y devuelve el resumen. _Verif.: `backup.service.test.ts`: cuenta vacía → juegos y entradas iguales al archivo, `loggedAt` original, el catálogo falso sin llamadas; cuenta con datos → juego del catálogo y propio emparejados (también con otro uso de mayúsculas y acentos), entrada existente intacta, nada modificado; un juego propio con el mismo título que uno del catálogo se añade; lo eliminado no cuenta y se añade; el idioma no cambia (CA 6, CA 7)._
- [ ] C2. Marcapáginas en `restoreBackup`: solo de entradas añadidas, en el orden del archivo, mientras quepan. _Verif.: tests: con 7 en la cuenta y 3 en el archivo → `added` 1, `noRoom` 2; el de una entrada omitida → `skipped` (CA 8)._
- [ ] C3. Repetir y concurrencia. _Verif.: tests: restaurar dos veces → la segunda todo omitido; dos a la vez (`Promise.all`) → sin duplicados; un error forzado a mitad (p. ej. espiar `insertMany` de entradas) → la cuenta queda como estaba (CA 9, CA 12)._
- [ ] C4. Abrir la ficha de un juego del catálogo restaurado pide su ficha al catálogo. _Verif.: test de `games.service` (o de ruta) con el catálogo falso: tras restaurar, `getGame` devuelve `details` del catálogo (spec §8)._
- [ ] C5. `rateLimits.ts`: límite `backup` (10 por hora y jugador; `TEST_RATE_LIMITS` lo sube). _Verif.: test con el límite real: la 11.ª restauración → `rate_limited`._
- [ ] C6. `controllers/backup.controller.ts` y `routes/backup.routes.ts`: `POST /backup/restore` detrás de `authenticate` y del límite, `validateBody(backupFileSchema)`, `200` con el resumen; montada en `routes/index.ts`. En `createApp`, `express.json({ limit: BACKUP_MAX_BYTES })` en `/api/v1/backup` antes del lector global. _Verif.: `backup.routes.test.ts`: válido → resumen; inválido → `invalid` con `details` y nada escrito; un archivo de 1 MB se acepta; más de 5 MB → 413 `invalid`; sin sesión → 401; las demás rutas siguen rechazando más de 100 kB (CA 11)._
- [ ] C7. Aislamiento. _Verif.: `isolation.test.ts`: lo que restaura un jugador queda solo en su cuenta; el resumen no lleva ids ni campos internos (`expectNoInternalFields`) (CA 14)._

## Bloque D — Datos de la web (plan §3.3)

- [ ] D1. `services/types.ts` (`BackupService.restore`, `Services.backup`) y `http/`: `POST /backup/restore`. _Verif.: `http.test.ts` con `fetch` falso: ruta, cuerpo JSON y el resumen; `invalid` como `ServiceError` con sus `details`._
- [ ] D2. Mock: `backup.restore` con el esquema de `contracts` y las mismas reglas que la API sobre su instantánea (incluida la `loggedAt` original). _Verif.: `services.backup.test.ts`: los casos de C1–C3 que no dependen de MongoDB (vacía, emparejar, omitir, marcapáginas sin sitio, dos veces, inválido sin escribir nada)._
- [ ] D3. `lib/backup.ts` → `buildBackup(games, entries, bookmarks, now)`. _Verif.: `backup.test.ts`: cabecera, versión y fecha; `ref` por juego; entradas y marcapáginas por juego; sin `captures`, `id`, `userId`, `gameId`, `suggestedGames`, email, nombre ni idioma; cuenta vacía; el resultado pasa `backupFileSchema`; ida y vuelta con el mock (crear → restaurar en otra instancia vacía → mismos datos) (CA 2, CA 3, CA 4)._
- [ ] D4. `lib/backup.ts` → `readBackupFile(text, size)` (`too_large`, `not_json`, `not_backup`, `too_new`), `backupFileName(date, locale)` y `restoreSummaryLines(summary)`. _Verif.: tests de cada error y de un archivo válido; nombre en los dos idiomas con la fecha local; líneas solo de cifras distintas de cero (CA 11)._
- [ ] D5. `lib/downloadFile.ts`: `Blob` + `URL.createObjectURL` + enlace con `download`, que se retira y libera la URL. _Verif.: test con `createObjectURL`/`revokeObjectURL` simulados: nombre, tipo `application/json` y URL liberada._
- [ ] D6. `hooks/useBackup.ts`: `download()` (carga, crea y descarga; `idle | working | error`) y la restauración (`choose(file)` → comprobar → confirmar → `restore()` → resumen o error; `cancel()`), con `onRestored` al terminar. _Verif.: `useBackup.test.tsx`: el archivo descargado (con `downloadFile` sustituido) pasa el esquema; un error de carga deja `error`; elegir un archivo malo da su clave de texto sin llamar al servicio; cancelar no llama al servicio; restaurar llama a `onRestored` y deja el resumen; cada error del servicio con su texto (CA 5, CA 11, CA 13)._

## Bloque E — Interfaz de la web (plan §3.3)

- [ ] E1. Textos `profile.data.*` en `es.ts` y `en.ts`: título, explicación, aviso de capturas, privacidad, botones, confirmación, nombre del archivo, resumen y errores. _Verif.: `i18n.test.ts`._
- [ ] E2. `features/profile/DataSection.tsx`: `h2`, explicación, aviso destacado de que las capturas no se guardan, nota de privacidad y los dos botones; `input type="file"` oculto (`accept=".json,application/json"`); `ConfirmDialog` (`busy`) con el nombre del archivo; región `aria-live` siempre montada con el resumen o el error. _Verif.: `DataSection.test.tsx`: sección, botones y aviso; descargar llama al hook y anuncia el error si falla; elegir un archivo abre la confirmación; cancelar la confirmación no restaura y devuelve el foco al botón; confirmar muestra el resumen con el recordatorio de las capturas; un archivo malo muestra su mensaje (CA 1, CA 5, CA 13, CA 15)._
- [ ] E3. `ProfilePage`: `DataSection` entre el idioma y la cuenta, con `onRestored` = recargar las estadísticas. _Verif.: test del Perfil: un solo `h1`, la sección está; tras restaurar, las estadísticas cambian; test con `renderApp`: tras restaurar, la Colección muestra el juego restaurado (CA 13)._
- [ ] E4. Contraste de los colores nuevos del aviso y de los mensajes (≥ 4.5:1). _Verif.: cálculo anotado en esta tarea._

## Bloque F — Contrato (plan §7)

- [ ] F1. Test de contrato: un jugador con juegos del catálogo y propios, entradas y marcapáginas; la web crea el respaldo con sus servicios HTTP (`buildBackup`), otro jugador lo restaura y ve los mismos juegos, entradas (con su `loggedAt`) y marcapáginas; restaurarlo otra vez no añade nada; un archivo inválido → `invalid`. _Verif.: `npm test -w @game-journal/api -- src/contract/webServices.contract.test.ts` (CA 6, CA 9, CA 10, CA 11)._

## Bloque G — Verificación

- [ ] G1. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y `npx prettier --check .` pasan; el bundle de la web no crece por Zod (comparar el tamaño de `index-*.js` con el actual, 490 kB) (CA 16). _Verif.: comandos._
- [ ] G2. **Manual** (usuario): descargar el respaldo de una cuenta con datos y abrirlo (legible, sin capturas, email ni ids); restaurarlo en la cuenta de demostración vacía y comprobar Colección, diario (fechas originales) y marcapáginas; restaurarlo otra vez (nada añadido); restaurar un archivo cualquiera renombrado a `.json` y uno con un campo cambiado a mano (mensajes, nada escrito); abrir la ficha de un juego del catálogo restaurado (se completa) (CA 2, CA 3, CA 6, CA 7, CA 9, CA 10, CA 11). _Verif.: checklist del usuario._
- [ ] G3. **Revisión visual** (usuario) de la sección "Tus datos" a 360, 768 y 1280 px: aviso de capturas visible, botones, confirmación y resumen (CA 1). _Verif.: revisión visual del usuario._
- [ ] G4. Accesibilidad: todo con teclado, foco tras la confirmación, anuncios con lector de pantalla. _Verif.: tests de E2 y comprobación manual del usuario (CA 15)._
- [ ] G5. Documentos: `CLAUDE.md` (sección "Tus datos", `POST /backup/restore`, formato y reglas, límite `backup`), README y PRD §7 (la 014 hecha). _Verif.: revisión del usuario._
- [ ] G6. Estados: spec `Implementada`, plan `Implementado`, tareas `Implementadas` (lo hace `/sdd-verify`). _Verif.: `/sdd-verify`._
