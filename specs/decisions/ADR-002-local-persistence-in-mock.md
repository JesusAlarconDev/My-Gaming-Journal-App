# ADR-002 — Persistencia local en el servicio mock

- **Estado:** Aprobada (junto con la spec 003)
- **Fecha:** 2026-11-06

## Contexto

El ADR-001 acordó empezar por el frontend con datos mock y, como consecuencia, aceptó que los cambios no sobrevivirían a una recarga. La feature 003 permite crear y editar entradas; sin conservarlas, el diario nunca se sentiría real y no se podría evaluar la experiencia de escribir en él. El backend, MongoDB y la autenticación siguen siendo de la fase 3.

## Decisión

El servicio mock guarda en `localStorage` las entradas y los juegos creados o modificados por el usuario, y los recupera al cargar. El resultado es "datos de ejemplo + cambios del usuario". La interfaz de servicios (`services/types.ts`) no menciona el almacenamiento y los componentes nunca tocan `localStorage` ni los datos mock.

## Razones

1. Permite usar la app de verdad durante la fase de frontend, sin adelantar backend.
2. Mantiene la regla del ADR-001: sustituir el mock por HTTP en la fase 3 no debe obligar a tocar ninguna vista.
3. No añade dependencias.

## Consecuencias

- (+) Las entradas y los juegos propios sobreviven a las recargas en el mismo navegador.
- (−) Los datos viven solo en un navegador: sin sincronización entre dispositivos ni entre pestañas (gana la última escritura).
- (−) Hay que tolerar que `localStorage` no esté disponible, esté lleno o contenga datos ilegibles: la app sigue funcionando con los datos de ejemplo y avisa sin bloquear.
- (−) Hace falta una forma de volver a los datos de ejemplo: la acción "Restaurar datos de ejemplo" en Perfil.
- Es **temporal**: en la fase 3 se sustituye por `HttpService` → API → MongoDB. Los datos de `localStorage` no se migran.

## Reglas derivadas

- `localStorage` solo se usa dentro de `services/mock`.
- Los datos guardados llevan una versión de formato; si no se reconocen, se ignoran.
- El servicio hace cumplir la regla "una entrada por (`userId`, `gameId`)", no solo la interfaz.
- Este ADR matiza la consecuencia "sin persistencia" del ADR-001; no lo sustituye.

## Actualización (feature 005)

La feature 005 permite eliminar entradas y juegos, y deshacerlo durante unos segundos. Esto amplía lo que el mock guarda, sin cambiar la decisión:

- La instantánea guardada gana un campo **opcional** `removedGameIds`: los juegos de ejemplo que el usuario ha eliminado. Los juegos de ejemplo salen del código, no de la instantánea, así que sin este campo un juego eliminado volvería a aparecer al recargar. Los juegos propios eliminados simplemente dejan de estar en `customGames`, y las entradas eliminadas dejan de estar en `entries`.
- **No sube la versión del formato.** Una instantánea sin el campo equivale a "ningún juego de ejemplo eliminado", así que lo que el usuario ya tenía guardado se sigue leyendo íntegro (subir la versión habría hecho que se ignorase, ver "Reglas derivadas"). Si el campo existe pero no es una lista de textos, la instantánea se trata como ilegible, como cualquier otra.
- Lo eliminado que todavía se puede deshacer vive en una **papelera en memoria que no se guarda**: al recargar, la eliminación es definitiva. "Restaurar datos de ejemplo" vacía `removedGameIds` y la papelera.
- Las reglas derivadas no cambian: `localStorage` solo se usa dentro de `services/mock`, y el servicio sigue haciendo cumplir "una entrada por (`userId`, `gameId`)", también al restaurar (`duplicate_entry`).

## Actualización (feature 007)

La feature 007 añade marcapáginas al libro, que también se guardan, sin cambiar la decisión:

- La instantánea gana otro campo **opcional**, `bookmarks`, con los marcapáginas (entrada, usuario, estilo, color y fecha). **No sube la versión del formato**: una instantánea sin el campo equivale a "ningún marcapáginas". Si el campo existe pero no es válido, la instantánea se trata como ilegible.
- Los marcapáginas de entradas que ya no existen se ignoran al leer. Eliminar una entrada o su juego quita su marcapáginas, y la papelera en memoria **no** lo conserva: deshacer devuelve la entrada sin marcapáginas.
- "Restaurar datos de ejemplo" borra también los marcapáginas.
- El servicio hace cumplir el máximo de marcapáginas y que haya como mucho uno por entrada.

## Actualización (feature 008)

La feature 008 añade la preferencia de idioma del usuario (`User.preferences.locale`), que también se guarda, sin cambiar la decisión:

- Se guarda a través de `UserService`; `localStorage` solo se sigue usando dentro de `services/mock`. Va en **su propia clave**, `game-journal:v1:preferences`, no en la instantánea, que no cambia. Sin la clave, el usuario no ha elegido idioma; un valor ilegible o desconocido se ignora (se trata como "sin elección").
- "Restaurar datos de ejemplo" **conserva** la preferencia: no es un dato de ejemplo.

## Actualización (spec 010, aprobada el 2026-11-28)

Con la 010 la app guarda sus datos en la API (MongoDB) y deja de usar el mock, que queda solo para los tests. La persistencia en `localStorage` deja de afectar a la app: lo que guardó el mock en las fases 1–2 se ignora, sin migrarlo ni borrarlo. El aviso de almacenamiento y "Restaurar datos de ejemplo" desaparecen de la interfaz. Esta decisión queda **sustituida por la API** para la app; sigue describiendo el comportamiento del mock en los tests.
