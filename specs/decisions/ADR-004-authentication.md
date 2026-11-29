# ADR-004 — Autenticación con JWT y refresh token rotado

- **Estado:** Aprobada (junto con la spec 011)
- **Fecha:** 2026-11-28
- **Resuelve:** `architecture.md` §6 #9 (método de autenticación)

## Contexto

Hasta la 011 la API actúa siempre para un usuario por defecto (`currentUser` → `defaultUserId`). Todos los modelos ya llevan `userId` y los servicios filtran por él, así que la autenticación solo tiene que decidir **quién** hace cada petición. Desde la 010 la web llega a la API por el proxy de Vite: un solo origen y sin CORS. Las opciones consideradas fueron una sesión con cookie, JWT y OAuth; OAuth queda fuera porque el PRD pide cuentas propias y no hay proveedor elegido.

## Decisión

1. **Cuentas con email y contraseña.** El email se guarda normalizado y es único. La contraseña se guarda solo como hash **Argon2id** con sal, con como mínimo los parámetros de OWASP. Requisitos: de 12 a 128 caracteres, con una mayúscula, una minúscula y un símbolo (decisión del usuario; NIST y OWASP desaconsejan las reglas de composición, y se le advirtió).
2. **Access token JWT de 15 minutos**, firmado con un algoritmo fijo (el plan lo concreta) y un secreto de `JWT_SECRET`. Lleva solo `sub`, `sid`, `iat`, `exp`, `iss` y `aud`. La web lo guarda **solo en memoria** y lo envía en `Authorization: Bearer`.
3. **Refresh token opaco** (≥ 256 bits aleatorios) en una cookie `httpOnly`, `Secure`, `SameSite=Strict`, con `Path=/api/v1/auth`. Dura 7 días y se renueva con cada uso, sin caducidad absoluta. Se **rota** en cada renovación y la base guarda solo su hash. Reutilizar uno ya rotado (fuera de un margen breve para pestañas simultáneas) cierra la sesión.
4. **Sesiones en la base** (colección propia, con TTL). La API comprueba en **cada petición autenticada** que la sesión `sid` sigue abierta: cerrar sesión, cerrar todas o cambiar la contraseña invalidan los access tokens al momento. El JWT deja de ser totalmente "sin estado"; se acepta por una consulta por índice.
5. **Defensas añadidas:** límite de intentos (429) en login, registro, renovación y cambio de contraseña; una defensa CSRF adicional en las rutas que usan la cookie; `Cache-Control: no-store`; mismo error para email inexistente y contraseña incorrecta; nada sensible en logs ni respuestas.
6. **Sin usuario por defecto.** La semilla crea una cuenta de demostración con los datos de ejemplo.

## Consecuencias

- Dependencias nuevas en la API (justificadas en el plan 011): Argon2id (nativa), JWT y rate limiting.
- Variable de entorno nueva obligatoria: `JWT_SECRET`.
- La web gana `AuthService`, rutas públicas (`/login`, `/register`) y renovación transparente en el cliente HTTP.
- Si en el despliegue la web y la API quedan en dominios distintos, hay que revisar `SameSite`, el `Path` de la cookie y CORS.
- Los datos guardados para el usuario por defecto antes de la 011 no se migran.
