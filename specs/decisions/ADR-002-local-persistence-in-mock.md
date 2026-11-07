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
