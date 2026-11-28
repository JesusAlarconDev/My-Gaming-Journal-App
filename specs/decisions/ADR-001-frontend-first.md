# ADR-001 — Estrategia Frontend-first con datos mock

- **Estado:** Cerrada (cumplida con la spec 010; modificada por ADR-002)
- **Fecha:** 2026-11-02
- **Revisada:** 2026-11-27
- **Cerrada:** 2026-11-28

## Contexto

Game Journal depende de una experiencia visual y emocional (scrapbook). Los requisitos de dominio aún se están descubriendo y el proveedor de datos de videojuegos no está decidido. Construir backend, base de datos y autenticación primero fijaría contratos prematuramente.

## Decisión

Comenzar por el frontend usando **datos mock**, sin Express, MongoDB, autenticación, upload ni integraciones externas. El acceso a datos se aísla tras **interfaces de servicio** en `apps/web/src/services/`, con tipos de dominio definidos en `packages/contracts`.

## Razones

1. Validar rápido el diseño y la experiencia, que es el diferenciador del producto.
2. Descubrir la forma real de los datos antes de fijar API y esquemas.
3. Menor complejidad y dependencias en la fase inicial.
4. Permitir decidir el proveedor de datos de juegos con más información.

## Consecuencias

- (+) Iteración visual rápida; contratos informados por uso real.
- (+) Sustituir la implementación mock (`createMockServices`) por una HTTP no debe requerir cambios en pantallas: solo cambia el objeto `services` que exporta `services/index.ts`.
- (−) Riesgo de que el mock diverja de la API real → mitigado tipando el mock con `contracts`.
- (−) ~~Sin persistencia, los cambios no sobreviven a recargas en esta fase.~~ Modificada por ADR-002: el mock guarda en `localStorage` lo que crea el usuario. Esos datos no se migran a la API.

## Reglas derivadas

- Los componentes **no** importan datos mock directamente. Solo `services/` importa desde `services/mock`.
- Los servicios devuelven `Promise` (aunque el mock sea síncrono) para mantener la misma firma que el futuro HTTP.
- El mock devuelve copias (`structuredClone`), como haría una respuesta de red: quien recibe los datos no puede modificar el estado del servicio.
- Los errores de los servicios son `ServiceError` con un código identificable (`not_found`, `invalid`, `duplicate_entry`, `duplicate_game`, `duplicate_bookmark`, `bookmark_limit`). La API real debe responder con los mismos códigos, para que las vistas no cambien.
- `SandboxService` (estado del almacenamiento y restaurar los datos de ejemplo) existe **solo en el mock**. La API real no lo ofrece, y su desaparición se decide en la spec que conecte el frontend con la API.
- La transición a la fase 3 requiere nueva spec y aprobación.

## Revisión (2026-11-27)

La estrategia se ha mantenido durante las Fases 1 y 2 (features 001 a 008). Todas las vistas leen y escriben a través de la interfaz de servicios (`services/types.ts`), y las reglas de negocio (una entrada por juego, eliminar en cascada y restaurar, límite de marcapáginas, preferencia de idioma) las hace cumplir el servicio, no la interfaz. Esas reglas son la especificación de lo que deberá validar la API.

Esta decisión se da por cerrada cuando:

1. Esté aprobado el ADR del backend (ADR-003: estructura de `apps/api`, MongoDB y validación con Zod en `contracts`).
2. La spec 010 (conectar el frontend a la API) esté implementada y se cumpla la consecuencia de arriba: el frontend funciona con la API cambiando solo `services/index.ts`.

A partir de ahí, el mock sigue existiendo solo para los tests y el desarrollo sin backend, si la spec 010 así lo decide.

## Actualización (spec 010, aprobada el 2026-11-28)

La spec 010 fija el destino del mock: la app usa **siempre** los servicios HTTP (`services/index.ts`), sin variable para elegir el mock, y `services/mock` queda **solo para los tests**. `SandboxService` sale de la interfaz `Services` y de la app (sin aviso de almacenamiento ni "Restaurar datos de ejemplo"); los datos de ejemplo se cargan con la semilla de la API. Las únicas vistas que cambian son las que dejan de usar el sandbox y `ErrorState`, que distingue "Error de servidor" de "No se puede conectar con el servidor" (códigos `internal` y `network`). Este ADR queda **cerrado** cuando la 010 esté implementada.

## Cierre (2026-11-28)

La spec 010 está implementada y se cumplen las dos condiciones de la revisión. El frontend funciona con la API cambiando el objeto `services` de `services/index.ts`; además se retiraron las piezas del sandbox y `ErrorState` distingue los fallos de red. Ninguna pantalla cambió por hablar con la API en lugar del mock. Un test de contrato (`apps/api/src/contract/`) ejecuta los servicios HTTP de la web contra la API real. Las reglas derivadas siguen valiendo para el mock que usan los tests, salvo la de `SandboxService`, que ya no existe.
