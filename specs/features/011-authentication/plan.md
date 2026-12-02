# 011 — Authentication · Plan

- **Estado:** Implementado

## 1. Enfoque

Construir de abajo arriba, con todo en verde después de cada paso:

1. **Contratos.** Reglas de email, nombre y contraseña, esquemas de autenticación, `User.email` y los códigos de error nuevos (RF-1, RF-3, RF-17).
2. **Núcleo de autenticación en la API, sin HTTP.** Modelo `Session`, hash Argon2id, firma y verificación de JWT y el servicio `auth.service` (registro, login, renovación con rotación y detección de reutilización, cierres de sesión, cambio de contraseña), probados directamente (RF-1 a RF-10).
3. **HTTP de la API.** Rutas `/auth/*`, cookie del refresh token, `authenticate` en lugar de `currentUser`, límites de intentos, defensa CSRF, `Cache-Control: no-store`. Se quita el usuario por defecto y se migran los tests existentes al helper con sesión (RF-11 a RF-17, RF-26).
4. **Configuración, semilla y documentación de la API.** `JWT_SECRET`, cuenta de demostración y `.env.example` (RF-6, RF-25).
5. **Servicios de la web.** `AuthService` en la interfaz, implementación HTTP con el access token en memoria y la renovación transparente, y el mock para los tests (RF-18, RF-19).
6. **Sesión y rutas en la web.** `SessionProvider`, rutas públicas y protegidas, pantallas `/login` y `/register`, sesión caducada e idioma (RF-20 a RF-22, RF-24).
7. **Perfil.** Sección "Cuenta" con el email, cambiar contraseña, cerrar sesión y cerrar todas (RF-23).
8. **Test de contrato** ampliado con la autenticación y el aislamiento entre usuarios (RF-26).
9. **Documentación y checklist manual** con el MongoDB local y la cuenta de demostración.

Los pasos 2–4 dejan la API protegida antes de que la web sepa iniciar sesión: entre el paso 3 y el 6 la app en el navegador no funciona contra la API (los tests sí, porque la web usa el mock). Se acepta porque los pasos se implementan seguidos; si hiciera falta probar la app a mitad, se hace tras el paso 6.

## 2. Estructura

```
packages/contracts/src/
  auth.ts                       # isValidEmail, normalizeEmail, passwordProblems, normalizePassword,
                                # EMAIL_MAX, DISPLAY_NAME_MAX, PASSWORD_MIN/MAX, PasswordRule; tipos AuthResponse…
  auth.test.ts
  schemas/auth.ts(+test)        # registerInputSchema, loginInputSchema, changePasswordInputSchema, authResponseSchema
  schemas/user.ts(+test)        # userSchema + email
  errors.ts                     # + unauthorized, invalid_credentials, email_taken, rate_limited
apps/api/
  package.json                  # + argon2, jose, express-rate-limit
  .env.example                  # + JWT_SECRET (con cómo generarla) y la cuenta de demostración
  src/
    app.ts                      # createApp({ jwtSecret, rateLimits? })
    server.ts                   # sin ensureDefaultUser; pasa JWT_SECRET
    config/env.ts(+test)        # + JWT_SECRET (≥ 32 caracteres)
    models/User.model.ts        # + email (único, parcial), passwordHash; toUser con email
    models/Session.model.ts     # nuevo
    services/passwords.ts(+test)# hashPassword, verifyPassword (Argon2id) y el hash ficticio
    services/tokens.ts(+test)   # createTokens(secret): signAccessToken, verifyAccessToken (jose)
    services/auth.service.ts(+test)
    services/users.service.ts   # − ensureDefaultUser, defaultUserId, DEFAULT_DISPLAY_NAME, forgetDefaultUser
    controllers/auth.controller.ts
    controllers/cookies.ts      # setRefreshCookie, clearRefreshCookie, readRefreshCookie
    middlewares/authenticate.ts(+test)   # sustituye a currentUser.ts (se borra)
    middlewares/sameOrigin.ts(+test)     # defensa CSRF
    middlewares/rateLimits.ts(+test)
    routes/auth.routes.ts(+test)
    routes/index.ts             # authenticate delante de users/games/entries/bookmarks
    routes/*.routes.ts          # sin router.use(currentUser)
    routes/protection.test.ts   # todas las rutas protegidas sin token → 401
    routes/isolation.test.ts    # dos usuarios
    scripts/sampleData.ts(+test)# cuenta de demostración
    types/express.d.ts          # + sessionId
    test/api.ts                 # signedInUser(), as(user), sin defaultUser
    test/factories.ts           # insertUser con email y passwordHash
    test/db.ts                  # sin forgetDefaultUser
    test/webServices.ts         # fetch con tarro de cookies
    contract/webServices.contract.test.ts   # + autenticación y aislamiento
apps/web/src/
  services/
    types.ts                    # + AuthService; Services.auth
    http/client.ts              # Authorization, renovación única y repetición
    http/session.ts(+test)      # el access token en memoria y la renovación compartida
    http/index.ts               # + auth
    http/http.test.ts           # + auth y renovación
    mock/index.ts, mock/data/users.ts   # + auth (sesión iniciada por defecto), MOCK_USER.email
  app/
    App.tsx                     # SessionProvider › LocaleGate › RouterProvider
    SessionProvider.tsx(+test)  # estado de la sesión y acciones
    LocaleGate.tsx(+test)       # idioma desde la sesión
    routes.tsx(+test)           # /login, /register públicas; el resto bajo RequireSession
    RequireSession.tsx, PublicOnly.tsx
  hooks/useSession.ts
  lib/safeRedirect.ts(+test)    # destino de vuelta seguro
  lib/authForms.ts(+test)       # validación de los formularios
  components/ui/TextField.tsx(+test)
  components/PasswordRequirements.tsx(+test)
  features/auth/
    AuthLayout.tsx, LoginPage.tsx(+test), RegisterPage.tsx(+test)
  features/profile/
    AccountSection.tsx, ChangePasswordForm.tsx, ProfilePage.account.test.tsx
  lib/i18n/es.ts, en.ts         # auth.*, profile.account.*, errores nuevos
  test/services.ts, setup.ts    # el mock empieza con sesión iniciada
README.md
```

## 3. Cambios por área

### 3.1 Contratos (paso 1)

- **`auth.ts`** (funciones puras, sin Zod, para que la web las use sin meter Zod en su bundle):
  - `EMAIL_MAX = 254`, `normalizeEmail(s)` (recorta y pasa a minúsculas) e `isValidEmail(s)` (una expresión sencilla `algo@algo.dominio` sin espacios, hasta `EMAIL_MAX`; la comprobación real de un email es enviarle un correo, fuera de alcance).
  - `DISPLAY_NAME_MAX = 40`; el nombre se recorta con `cleanTitle` (ya existe).
  - `PASSWORD_MIN = 12`, `PASSWORD_MAX = 128`, `type PasswordRule = 'min_length' | 'max_length' | 'uppercase' | 'lowercase' | 'symbol'` y `passwordProblems(password): PasswordRule[]`. La longitud se cuenta en **puntos de código** (`[...password].length`), no en unidades UTF-16. Mayúscula `\p{Lu}`, minúscula `\p{Ll}`, símbolo `[^\p{L}\p{N}\s]` (flag `u`).
  - `normalizePassword(s)`: `s.normalize('NFC')`. Se aplica antes de comprobar las reglas y antes de calcular o verificar el hash, en el registro, el login y el cambio de contraseña, para que la misma contraseña escrita en dos teclados (`é` compuesta o con tilde combinada) sea la misma.
- **`schemas/auth.ts`:**
  - `registerInputSchema`: `email` (string → `normalizeEmail` → `isValidEmail`), `password` (`passwordProblems` vacío; cada regla incumplida es un issue con `message` = la `PasswordRule`, así `details` dice cuál falta), `displayName` (recortado, 1–`DISPLAY_NAME_MAX`).
  - `loginInputSchema`: `email` normalizado y `password` no vacía de como mucho 1024 caracteres. **No** se aplican las reglas de composición al iniciar sesión (solo al crearla): así un cambio futuro de reglas no deja fuera a nadie, y el error sigue siendo `invalid_credentials`.
  - `changePasswordInputSchema`: `currentPassword` (como en el login) y `newPassword` (como en el registro).
  - `authResponseSchema`: `{ accessToken: string, user: userSchema }`.
- **`schemas/user.ts`:** `userSchema` gana `email: z.string()`. El test de tipos se actualiza.
- **`errors.ts`:** `API_ERROR_CODES` gana `unauthorized`, `invalid_credentials`, `email_taken` y `rate_limited`. La web los recibe solos (`ServiceErrorCode = ApiErrorCode | 'network'`).

### 3.2 Núcleo de autenticación en la API (paso 2)

- **`User.model.ts`:** `email` (required, guardado normalizado) y `passwordHash` (required, `select: false` para que ninguna consulta lo traiga por descuido). Índice único `users_email_unique` **parcial** (`{ email: { $type: 'string' } }`), para que un usuario antiguo sin email (el "Alex" de desarrollo) no choque. `toUser` añade `email` y nunca `passwordHash`.
- **`Session.model.ts`:** `userId`, `refreshTokenHash`, `previousTokenHash?`, `rotatedAt?`, `expiresAt`, `createdAt`. Índices: `refreshTokenHash` único, `previousTokenHash` (disperso), `userId`, y TTL sobre `expiresAt` (`expireAfterSeconds: 0`). El `_id` es el `sid` del JWT.
- **`passwords.ts`** (paquete `argon2`): `hashPassword` con Argon2id, `memoryCost: 19456` (19 MiB), `timeCost: 2`, `parallelism: 1` (configuración mínima de OWASP); el hash en formato PHC lleva la sal y los parámetros. `verifyPassword(hash, password)` usa `argon2.verify` (tiempo constante). `dummyVerify(password)` verifica contra un hash ficticio calculado una sola vez, para que un email inexistente tarde lo mismo que una contraseña incorrecta (RF-2).
- **`tokens.ts`** (paquete `jose`): `createTokens(secret)` devuelve `signAccessToken({ userId, sessionId })` y `verifyAccessToken(token)`. HS256 con la clave `new TextEncoder().encode(secret)`; claims `sub`, `sid`, `iat`, `exp` (15 min), `iss: 'game-journal-api'`, `aud: 'game-journal-web'`. La verificación pasa `algorithms: ['HS256']`, `issuer`, `audience` y exige `sub` y `sid`; cualquier fallo es `ApiError('unauthorized')` sin decir por qué.
- **Refresh token:** `randomBytes(32).toString('base64url')` (256 bits). La base guarda `sha256` en hex: al tener 256 bits aleatorios no necesita un hash lento, y así se busca por índice.
- **`auth.service.ts`** (sin Express; recibe `tokens`):
  - `register(input)`: hash → crea el usuario (un `E11000` en el email es `email_taken`) → `startSession`.
  - `login({ email, password })`: busca por email con `+passwordHash`; si no existe, `dummyVerify` y `invalid_credentials`; si no coincide, `invalid_credentials`.
  - `startSession(userId)`: crea la sesión con un refresh token nuevo y `expiresAt = ahora + 7 días`; devuelve `{ accessToken, refreshToken, user }`.
  - `refresh(refreshToken)`: con `h = sha256(token)`, un `findOneAndUpdate({ refreshTokenHash: h, expiresAt > ahora })` atómico rota el token (`previousTokenHash = h`, `rotatedAt = ahora`, `refreshTokenHash` nuevo, `expiresAt = ahora + 7 días`). Si no encuentra nada, busca `previousTokenHash: h`:
    - con `rotatedAt` hace **menos de 30 s** (margen de pestañas o peticiones simultáneas): devuelve solo un access token nuevo, **sin** tocar la cookie (el navegador ya tiene la nueva, porque las cookies se comparten entre pestañas);
    - si no: **reutilización** → borra esa sesión y `unauthorized`.
    - si no existe en ningún campo: `unauthorized`.
  - `logout(refreshToken?)`: borra la sesión con ese hash (actual o anterior); sin token no hace nada.
  - `logoutAll(userId)`: borra todas sus sesiones.
  - `changePassword(userId, sessionId, input)`: verifica la actual (`invalid_credentials` si no); guarda el hash nuevo, borra **todas** las sesiones del usuario y abre una nueva con `startSession`. Así la sesión actual sigue abierta con tokens nuevos y cualquier token anterior, incluido el access token actual, deja de valer (RF-4, RF-10).
  - `authenticate(accessToken)`: `verifyAccessToken` y `SessionModel.exists({ _id: sid, userId: sub, expiresAt > ahora })` (una consulta por índice); devuelve `{ userId, sessionId }` o `unauthorized`. Un usuario borrado con sesiones vivas no puede ocurrir por la API, pero si pasa, `getUser` responde `not_found`; para RF-12 basta la sesión.

### 3.3 HTTP de la API (paso 3)

- **`createApp({ jwtSecret, rateLimits })`**: crea `tokens` y los límites (por app, así cada instancia de test empieza de cero) y los pasa a las rutas. `trust proxy` se deja **desactivado**: la IP es la de la conexión, que no se puede falsificar con cabeceras. En desarrollo todas las peticiones llegan del proxy de Vite (`127.0.0.1`), lo que solo hace los límites por IP más estrictos para el único jugador local; el despliegue configurará `trust proxy` para su proxy.
- **Rutas `/api/v1/auth`** (`auth.routes.ts`), todas con `Cache-Control: no-store`:

  | Ruta | Middlewares | Respuesta |
  |---|---|---|
  | `POST /register` | `registerLimit`, `sameOrigin`, `validateBody(registerInputSchema)` | 201 `{ accessToken, user }` + cookie |
  | `POST /login` | `loginLimits`, `sameOrigin`, `validateBody(loginInputSchema)` | 200 `{ accessToken, user }` + cookie |
  | `POST /refresh` | `refreshLimit`, `sameOrigin` | 200 `{ accessToken, user }` (+ cookie nueva al rotar) |
  | `POST /logout` | `sameOrigin` | 204, borra la cookie |
  | `POST /logout-all` | `authenticate`, `sameOrigin` | 204, borra la cookie |
  | `POST /password` | `authenticate`, `passwordLimit`, `sameOrigin`, `validateBody(changePasswordInputSchema)` | 200 `{ accessToken, user }` + cookie |

- **Cookie** (`controllers/cookies.ts`): nombre `gj_refresh`, con `res.cookie` de Express: `httpOnly`, `secure: true`, `sameSite: 'strict'`, `path: '/api/v1/auth'`, `maxAge` 7 días. `clearCookie` con las mismas opciones. Para leerla, una función de pocas líneas que busca `gj_refresh` en la cabecera `Cookie` (Express 5 no la parsea y no hace falta `cookie-parser` para una sola cookie). No se usa el prefijo `__Host-` porque exige `Path=/`, y limitar el `Path` a `/api/v1/auth` es lo que impide que la cookie viaje con el resto de peticiones.
- **`authenticate`**: lee `Authorization: Bearer <token>` (otro esquema o ninguno → `unauthorized`) y llama a `auth.authenticate`; pone `req.userId` y `req.sessionId`. Se monta en `routes/index.ts` delante de `/users`, `/games`, `/entries` y `/bookmarks`, y cada router deja de hacer `router.use(currentUser)`. `currentUser.ts` se borra.
- **`sameOrigin`** (CSRF, RF-16), en las rutas de `/auth` que cambian algo: rechaza con `unauthorized` (403) si la cabecera `Sec-Fetch-Site` existe y no es `same-origin` ni `none`, y exige `Content-Type: application/json` (un formulario de otro sitio no puede enviarla, y un `fetch` de otro origen con ella necesita una comprobación previa de CORS que la API no concede). El cliente HTTP ya envía JSON; `refresh` y `logout` envían `{}`. Los clientes que no son navegadores (el test de contrato) no envían `Sec-Fetch-Site` y pasan.
- **Límites** (`express-rate-limit`, almacén en memoria: hay un solo proceso). Al superarse, el `handler` responde con el formato de error de la API (`rate_limited`, 429) y la cabecera `Retry-After` (`standardHeaders: 'draft-8'`, `legacyHeaders: false`, más `Retry-After` explícito si la versión no la pone).

  | Límite | Clave | Ventana | Máximo |
  |---|---|---|---|
  | `loginLimits` (fallos) | IP + email normalizado | 15 min | 5 fallos (`skipSuccessfulRequests`) |
  | `loginLimits` (total) | IP | 15 min | 50 |
  | `registerLimit` | IP | 1 h | 10 |
  | `refreshLimit` | IP | 15 min | 120 |
  | `passwordLimit` | `userId` | 15 min | 5 |

  La IP pasa por `ipKeyGenerator` (agrupa IPv6 por /56). No bloquea la cuenta: pasada la ventana se puede volver a intentar. `createApp` acepta `rateLimits` para que los tests normales usen límites altos y el test de límites use los reales.
- **Errores:** `ERROR_STATUS` gana `unauthorized: 401`, `invalid_credentials: 401`, `email_taken: 409`, `rate_limited: 429`. El `errorHandler` solo registra en consola el error inesperado (nunca la petición, sus cabeceras ni su cuerpo), como hoy; se añade un test que lo fija.
- **`users.service.ts`:** se quitan `ensureDefaultUser`, `defaultUserId`, `forgetDefaultUser` y `DEFAULT_DISPLAY_NAME`. `server.ts` deja de crear el usuario y pasa `env.JWT_SECRET` a `createApp`.
- **Tests de la API:** `test/api.ts` pasa de `defaultUser()` a `signedInUser(overrides?)`, que inserta un usuario (con un `passwordHash` precalculado una vez por archivo, para no pagar Argon2 en cada test) y abre su sesión con `startSession`, y `as(user)`, que devuelve `get/post/put/patch/delete` de `supertest` con la cabecera `Authorization`. Los 26 usos de `defaultUser` en los tests se cambian por estos helpers. `INTERNAL_FIELDS` gana `passwordHash`, `refreshTokenHash` y `previousTokenHash`.

### 3.4 Configuración, semilla y documentación (paso 4)

- **`config/env.ts`:** `JWT_SECRET: z.string().min(32)`. El mensaje de error nombra la variable, nunca su valor (ya es así).
- **`.env.example`:** `JWT_SECRET=` vacío, con la orden para generarlo: `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`; y la cuenta de demostración.
- **Semilla:** constantes `DEMO_EMAIL = 'demo@example.com'` (dominio reservado para ejemplos) y `DEMO_PASSWORD = 'Diario-de-juegos-2026'` (cumple RF-3), `DEMO_DISPLAY_NAME = 'Alex'`. `runSeed`: (1) borra los usuarios **sin email** que quedaran de antes de la 011 y sus juegos, entradas, marcapáginas y sesiones; (2) crea o actualiza la cuenta de demostración (vuelve a calcular el hash de su contraseña y cierra sus sesiones); (3) carga los datos de ejemplo para ella (`seedSampleData`, como hoy). Sigue negándose con `NODE_ENV=production`, así que la contraseña conocida nunca llega a producción. Imprime el email (no la contraseña, que está en el README).
- **README:** `JWT_SECRET`, la cuenta de demostración y que `npm run seed` hay que volver a ejecutarlo tras actualizar a la 011.

### 3.5 Servicios de la web (paso 5)

- **`services/types.ts`:**

  ```ts
  export interface AuthService {
    /** Opens a session for a new account. Raises `email_taken`, `invalid`, `rate_limited`. */
    register(input: RegisterInput): Promise<User>;
    /** Raises `invalid_credentials`, `rate_limited`. */
    login(input: LoginInput): Promise<User>;
    /** The session kept by the browser, or `undefined` when there is none. */
    restoreSession(): Promise<User | undefined>;
    /** Never fails: without the API, the session is forgotten here and expires there. */
    logout(): Promise<void>;
    logoutAll(): Promise<void>;
    /** Raises `invalid_credentials`, `invalid`, `rate_limited`. Keeps this session open. */
    changePassword(input: ChangePasswordInput): Promise<void>;
    /** Called when the session ends by itself (it could not be renewed). Returns how to stop listening. */
    onSessionExpired(listener: () => void): () => void;
  }
  ```

  `Services` gana `auth`. Las vistas no ven tokens.

- **`http/session.ts`:** guarda el access token **en una variable del cierre** (nunca en `localStorage`, `sessionStorage` ni cookies) y la **renovación compartida**: `renew()` devuelve la promesa en curso si ya hay una, así varias peticiones que fallan a la vez esperan a la misma renovación (RF-19). Avisa a los oyentes de `onSessionExpired` cuando una renovación falla con `unauthorized` (no cuando falla por `network`: sin red no se sabe si la sesión terminó, y la vista muestra su error de conexión).
- **`http/client.ts`:** añade `Authorization: Bearer` si hay token. Ante un `unauthorized` de una ruta que no sea de `/auth`, llama a `renew()` y repite la petición **una vez**; si la renovación falla, propaga `unauthorized`. Sin renovación proactiva: la reactiva basta y es más sencilla (15 min de vida, una petición extra cada vez que caduca).
- **`http/index.ts`:** `auth.restoreSession` = `POST /auth/refresh` (`unauthorized` → `undefined`); `login`/`register`/`changePassword` guardan el `accessToken` de la respuesta; `logout`/`logoutAll` olvidan el token pase lo que pase (los errores de `logout` se ignoran; `logoutAll` sí propaga el suyo, para que el Perfil diga que no pudo).
- **Mock (`services/mock`):** `auth` en memoria, con la sesión **iniciada por defecto** (`MOCK_USER`, que gana `email: 'alex@example.com'`), así los tests actuales no cambian. `MOCK_PASSWORD` para los tests de login; `register` responde `email_taken` con el email de `MOCK_USER` y, si no, inicia la sesión con el usuario nuevo (los datos de ejemplo no cambian: el mock es de un solo jugador). `onSessionExpired` tiene un disparador solo para tests (`expireSession()`, en `MockServices`). `resetSampleData` vuelve a la sesión iniciada.

### 3.6 Sesión y rutas en la web (paso 6)

- **`app/SessionProvider.tsx`** + **`hooks/useSession.ts`**: estado `{ status: 'restoring' } | { status: 'signedIn', user } | { status: 'signedOut', reason?: 'expired' }` y acciones `login`, `register`, `logout`, `logoutAll`, `changePassword`, que llaman a `services.auth` y actualizan el estado. Al montar llama a `restoreSession`; un error que no sea `unauthorized` (API parada) deja `signedOut` y la pantalla de login mostrará el error de conexión al intentarlo. Se suscribe a `onSessionExpired` → `signedOut` con `reason: 'expired'`.
- **`App.tsx`:** `SessionProvider › LocaleGate › RouterProvider`. **`LocaleGate`** muestra "Cargando…" mientras `restoring`, y usa `session.user.preferences.locale ?? navegador` con `key` = id del usuario (o `signed-out`), así al iniciar sesión se aplica el idioma del usuario y al cerrarla se vuelve al del navegador (RF-23, RF-24). Deja de llamar a `getCurrentUser`. Header y Perfil siguen con `useCurrentUser` (sin cambios).
- **Rutas (`routes.tsx`):** dos ramas en la raíz:
  - `PublicOnly` (sin layout de navegación) con `/login` y `/register`. Con sesión iniciada lleva a `safeRedirect(next)`.
  - `RequireSession` con el `AppLayout` y las rutas actuales. Sin sesión lleva a `/login?next=<ruta+consulta>`.
- **`RequireSession`** no desmonta la página al caducar la sesión: sigue pintando el `Outlet` y navega a `/login` en un efecto. Así `useUnsavedChangesGuard` (`useBlocker`) puede interceptar la navegación del libro con un borrador: si el jugador se queda, su borrador sigue en pantalla y guardar fallará con su mensaje de error; en la siguiente navegación se vuelve a llevar a `/login`. Con `restoring` no se llega aquí (lo cubre `LocaleGate`); con `signedOut` en la carga inicial, redirige con `<Navigate replace>`.
- **`lib/safeRedirect.ts`:** `safeRedirect(next)` acepta solo rutas internas: empieza por `/`, no por `//` ni `/\`, sin esquema ni caracteres de control, y no es `/login` ni `/register`; si no, `/`. Se analiza con `new URL(next, origen ficticio)` comprobando que el origen no cambia.
- **Pantallas** (`features/auth/`): `AuthLayout` (marca, tarjeta de papel con el estilo Cozy Scrapbook, sin Sidebar ni MobileNav; un `<main>` y un `h1` con `PageHeader`, `useDocumentTitle`). `LoginPage` y `RegisterPage` según RF-20:
  - Campos con **`components/ui/TextField`** (nuevo, del Design System: `label`, `input`, pista y error con `aria-describedby` y `aria-invalid`); se usa en login, registro y cambio de contraseña. `autocomplete`: `email`, `current-password`, `new-password`, `name`.
  - **`components/PasswordRequirements`** (nuevo, en el registro y el cambio de contraseña): lista de las 4 reglas (12 caracteres, mayúscula, minúscula, símbolo) con un icono de `lucide-react` y el texto "cumplido / pendiente" para lectores de pantalla (no solo color), calculada con `passwordProblems` de `contracts`. Las reglas no se anuncian en cada pulsación (sin `aria-live`); el error del envío sí.
  - La validación (`lib/authForms.ts`: `validateLogin`, `validateRegister`, `validatePasswordChange`) se ejecuta al enviar; con errores, el foco va al primer campo con error. Los errores de la API se muestran en una región `role="alert"` del formulario (`invalid_credentials`, `email_taken`, `rate_limited`, `network`, `internal`); un `invalid` con `details` se reparte por campos. Tras un error la contraseña se queda escrita (los gestores de contraseñas lo esperan) y el email no se borra.
  - El botón se deshabilita y dice "Entrando…" / "Creando cuenta…" mientras se envía.
  - Con `?next` y `reason: 'expired'`, el login muestra "Tu sesión ha caducado. Vuelve a iniciar sesión." (`role="status"`).

### 3.7 Perfil (paso 7)

- **`AccountSection`** (sección "Cuenta", `h2`): el email (`useSession().user.email`), "Cerrar sesión" (`Button`), "Cerrar todas las sesiones" (`Button` variante `danger` + `ConfirmDialog destructive`, con `busy`) y **`ChangePasswordForm`**: actual, nueva (con `PasswordRequirements`) y confirmación; al terminar, mensaje de éxito (`role="status"`) y campos vacíos; errores como en las pantallas de autenticación.
- Tras cerrar sesión o cerrar todas, el estado pasa a `signedOut` y `RequireSession` lleva a `/login` (sin `next`); los datos cargados desaparecen al desmontarse las vistas y el idioma vuelve al del navegador (`LocaleGate`).

### 3.8 Test de contrato (paso 8)

- **`test/webServices.ts`:** el `fetch` de los servicios HTTP de la web pasa por un **tarro de cookies** mínimo: guarda `gj_refresh` de `Set-Cookie` (respeta `Max-Age=0` y `Path`) y la envía en las peticiones a `/api/v1/auth`. Hace falta porque el `fetch` de Node no guarda cookies como el navegador. `startWebServices()` devuelve además `signUp(email?)`, que registra un usuario por los servicios de la web.
- **Flujos nuevos:** registrarse y leer `users/me` con el email; `email_taken`; login correcto e `invalid_credentials`; `restoreSession` con la cookie y sin ella; un access token caducado se renueva solo (con un `createApp` de duración corta o forzando un token caducado); `logout` y después `restoreSession` → `undefined`; `changePassword` y login con la nueva; dos usuarios: uno no ve ni puede tocar los juegos, entradas y marcapáginas del otro. Los flujos existentes se ejecutan tras registrarse.

### 3.9 Textos (i18n)

Claves nuevas en `es.ts` y `en.ts` (textos exactos en la implementación, revisados por el usuario), por ejemplo:

| Clave | Español |
|---|---|
| `auth.login.title` | Iniciar sesión |
| `auth.login.submit` / `submitting` | Iniciar sesión / Entrando… |
| `auth.login.toRegister` | ¿Aún no tienes cuenta? Crear una cuenta |
| `auth.register.title` | Crear una cuenta |
| `auth.register.submit` / `submitting` | Crear cuenta / Creando cuenta… |
| `auth.register.toLogin` | Ya tengo cuenta |
| `auth.field.email` / `password` / `displayName` | Email / Contraseña / Nombre |
| `auth.password.rule.min_length` | Al menos 12 caracteres |
| `auth.password.rule.uppercase` / `lowercase` / `symbol` | Una letra mayúscula / Una letra minúscula / Un símbolo (por ejemplo ! # €) |
| `auth.password.met` / `unmet` | (cumplido) / (pendiente) — solo para lectores de pantalla |
| `auth.error.invalidCredentials` | El email o la contraseña no son correctos. |
| `auth.error.emailTaken` | Ya existe una cuenta con ese email. |
| `auth.error.rateLimited` | Demasiados intentos. Espera unos minutos y vuelve a intentarlo. |
| `auth.error.required` / `invalidEmail` / `passwordsDontMatch` | Este campo es obligatorio. / Escribe un email válido. / Las contraseñas no coinciden. |
| `auth.sessionExpired` | Tu sesión ha caducado. Vuelve a iniciar sesión. |
| `profile.account.title` / `email` | Cuenta / Email |
| `profile.account.logout` / `logoutAll` | Cerrar sesión / Cerrar todas las sesiones |
| `profile.account.logoutAllConfirm` | Se cerrará la sesión en todos tus dispositivos, también en este. |
| `profile.account.changePassword` / `currentPassword` / `newPassword` / `confirmPassword` | Cambiar contraseña / Contraseña actual / Contraseña nueva / Repite la contraseña nueva |
| `profile.account.passwordChanged` | Contraseña cambiada. Las demás sesiones se han cerrado. |

Los errores `network` e `internal` reutilizan los textos de la 010.

## 4. Decisiones técnicas

| Decisión | Justificación | Alternativa descartada |
|---|---|---|
| `jose` para los JWT | Sin dependencias, ESM, mantenida, exige declarar los algoritmos al verificar | `jsonwebtoken` (CommonJS, más dependencias, historial de confusión de algoritmos); escribir HS256 a mano (no se hace criptografía propia) |
| HS256 con `JWT_SECRET` ≥ 32 caracteres | Un solo servicio firma y verifica: no hace falta clave pública | RS256/EdDSA (útiles si otro servicio verificara; más configuración) |
| Paquete `argon2` | Argon2id decidido en la spec; es la librería más usada, con binarios precompilados para Windows x64 y Node 22 (no compila en `npm install`) | `@node-rs/argon2` (también válida; se queda como plan B si el binario falla); `crypto.argon2` de Node (solo desde Node 24; el proyecto usa 22.14) |
| Parámetros Argon2id m=19 MiB, t=2, p=1 | Mínimo de OWASP; rápido en los tests | Los valores por defecto de la librería (64 MiB): más memoria por login sin necesidad para una app personal |
| `express-rate-limit` en memoria | Un solo proceso; integra con Express 5 y da `ipKeyGenerator` para IPv6 | Hacerlo a mano (fácil equivocarse con las ventanas y las cabeceras); almacén en Redis (no hay Redis) |
| Leer la cookie a mano | Es una sola cookie con valor base64url; `res.cookie`/`clearCookie` ya vienen en Express | `cookie-parser` (dependencia para una línea) |
| Refresh token opaco guardado con SHA-256 | 256 bits aleatorios no se pueden adivinar; un hash rápido permite buscarlo por índice | Refresh token JWT (no aporta nada: la base es la fuente de verdad); hash lento (innecesario con esa entropía) |
| Margen de reutilización de 30 s sin rotar | Las pestañas comparten la cookie, así que la petición rezagada solo necesita un access token | Sin margen (dos peticiones simultáneas cerrarían la sesión); devolver el token nuevo otra vez (la base no guarda su valor) |
| Cambiar la contraseña cierra todas y abre una sesión nueva | Invalida también el access token actual y da tokens nuevos (RF-4) con el mismo código que el login | Borrar todas menos la actual (el access token anterior seguiría valiendo) |
| CSRF: `Sec-Fetch-Site` + `Content-Type: application/json` | Además de `SameSite=Strict`; sin estado ni tokens extra | Token CSRF de doble envío (más piezas para un caso ya cubierto) |
| `trust proxy` desactivado | La IP no se puede falsificar con `X-Forwarded-For` | Confiar en la cabecera (cualquiera esquivaría los límites) |
| Reglas de contraseña en `contracts` sin Zod | La web las usa para la lista de requisitos sin meter Zod en su bundle | Duplicarlas en la web |
| `next` en la consulta de `/login` | Sobrevive a recargar la página; se valida con `safeRedirect` | Estado de navegación (se pierde al recargar) |
| Renovación solo reactiva | Menos código; una petición extra cada 15 min | Temporizador que renueva antes de caducar |
| `RequireSession` no desmonta la página al caducar | El aviso de cambios sin guardar del libro sigue funcionando | `<Navigate>` inmediato (perdería el borrador) |
| Mock con la sesión iniciada por defecto | Los tests de vistas actuales no cambian | Iniciar sesión en cada test |

## 5. Dependencias

Nuevas en `apps/api` (dependencias de producción): **`argon2`** (^0.45), **`jose`** (^6.2) y **`express-rate-limit`** (^8.7). Las tres admiten Node 22.14 y se publicaron hace más de dos semanas. Ninguna en la web ni en `contracts`. Se instalan desde la raíz con `npm install <paquete> -w @game-journal/api` (CLAUDE.md: no desde `apps/api`).

## 6. Impacto en documentos base

- **`data-model.md`:** la entidad `Session` gana `rotatedAt?` (añadido al aprobar el plan). El resto ya se aplicó al aprobar la spec.
- **ADR-004:** sin cambios (el plan concreta lo que el ADR deja al plan: HS256, `jose`, la defensa CSRF).
- **`architecture.md` §5:** dependencias de la 011 (al verificar).
- **CLAUDE.md** (al verificar): sin usuario por defecto, `JWT_SECRET`, cuenta de demostración, `signedInUser`/`as` en los tests de la API, el mock con sesión iniciada y `expireSession()`, las rutas públicas y `RequireSession`.

## 7. Verificación

| CA | Cómo |
|---|---|
| 1 | Test de `auth.routes` (registro → 201, `user.displayName`, listas vacías) + test de `RegisterPage` (lleva a `/`) + checklist |
| 2 | Tests de `passwordProblems` y de `registerInputSchema` (cada regla, puntos de código, Unicode) + test de la ruta (`email_taken` con mayúsculas y espacios, `details`) |
| 3 | Test de servicio: el documento guarda un hash `$argon2id$v=19$m=19456,t=2,p=1$…` y la sesión un hex de 64; `expectNoInternalFields` en todas las respuestas de `/auth` |
| 4 | Test de ruta: email inexistente y contraseña incorrecta dan el mismo cuerpo |
| 5 | Test de ruta: `Set-Cookie` con `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age=604800` y `Cache-Control: no-store` |
| 6 | Tests de `tokens` y `authenticate`: otra firma, `alg: none`, HS512, caducado, otro `iss`/`aud`, sin `sid` |
| 7 | Tests de servicio y ruta: rotación, reutilización dentro y fuera del margen (reloj simulado con `vi.setSystemTime`), sin cookie, caducada |
| 8 | Tests de ruta: tras `logout`, `logout-all` y `password`, los tokens anteriores dan 401 |
| 9 | Test de ruta de `password` |
| 10 | `protection.test.ts` recorre la tabla de rutas protegidas sin token |
| 11 | `isolation.test.ts` con dos usuarios: listar, leer, editar, eliminar, restaurar y marcapáginas → `not_found`; mismo título en los dos |
| 12 | Test de límites con los valores reales: el 6.º fallo da 429 con `Retry-After`; con `vi.setSystemTime` pasada la ventana vuelve a dejar |
| 13 | Test de `env` sin `JWT_SECRET` y con uno corto; el mensaje no contiene el valor |
| 14 | Tests de `safeRedirect` (`//evil.example`, `https://…`, `/\evil`, `javascript:`, `/login`) y de rutas (`/collection?q=x` → `/login?next=…` → vuelve) |
| 15 | Checklist manual |
| 16 | `http.test.ts`: 401 → refresh → repite; tres peticiones a la vez → un solo `refresh` |
| 17 | Test de `SessionProvider`/rutas con `expireSession()` del mock → `/login` con el aviso |
| 18 | Test de `session.ts` (no escribe en `localStorage`, `sessionStorage` ni `document.cookie`) + checklist con las herramientas del navegador |
| 19 | `ProfilePage.account.test.tsx` |
| 20 | Tests de `TextField`, `PasswordRequirements` y formularios (etiquetas, `aria-invalid`, `aria-describedby`, foco al primer error) + checklist con teclado y gestor de contraseñas |
| 21 | `i18n.test.ts` (claves y marcadores) + test de `LocaleGate` (login en el idioma del navegador, después el del usuario, al cerrar sesión otra vez el del navegador) |
| 22 | Test de `sampleData` (crea la cuenta, se puede iniciar sesión, borra usuarios sin email) + checklist |
| 23 | Test de contrato |
| 24 | Test de `errorHandler` (con `console.error` espiado y una petición con `Authorization` y cookie: el log no las contiene) + revisión de que la API no registra peticiones |
| 25 | `npm run build`, `typecheck`, `lint`, `test`, `npx prettier --check .` |

**Checklist manual** (con Docker, `JWT_SECRET` en `.env`, semilla, `npm run dev:api` y `npm run dev`):

1. Abrir la app sin sesión → `/login`. Entrar con la cuenta de demostración → Dashboard con los datos de ejemplo.
2. Recargar → sigue la sesión. Ver en las herramientas del navegador que `gj_refresh` es `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/v1/auth`, y que no hay tokens en `localStorage`/`sessionStorage`.
3. Registrar una cuenta nueva (comprobando que la lista de requisitos marca cada regla) → Colección vacía; volver a la demo y ver que sus datos no se mezclan.
4. Abrir `/collection?q=zelda` sin sesión → login → vuelve a esa dirección.
5. Cambiar la contraseña; en otra ventana privada con la sesión anterior, la siguiente acción lleva a `/login`.
6. "Cerrar todas las sesiones" (con confirmación) → `/login` en el idioma del navegador.
7. Cinco contraseñas incorrectas → aviso de demasiados intentos.
8. Teclado y lector de pantalla en login, registro y cambio de contraseña; un gestor de contraseñas rellena y guarda.
9. Con la API parada, el login muestra "No se puede conectar con el servidor…".

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| `argon2` es nativo: su binario puede no cargar en Windows o en otra máquina | Trae binarios precompilados para win32-x64; se comprueba en el primer bloque. Plan B: `@node-rs/argon2`, con una API casi idéntica (solo cambia `passwords.ts`) |
| La cookie `Secure` sobre `http://localhost` a través del proxy de Vite | Chrome y Firefox aceptan cookies `Secure` en `localhost`; se comprueba en la checklist (paso 2). Si un navegador no la guarda, se documenta usar Chrome o Firefox en desarrollo; no se relaja `Secure` |
| Migrar los 26 usos de `defaultUser` en los tests de la API rompe muchos archivos a la vez | Helpers `signedInUser`/`as` primero; cambio mecánico, archivo a archivo, con los tests en verde en cada bloque |
| Argon2 hace lentos los tests | Hash precalculado por archivo en `signedInUser`; los tests de registro y login son pocos |
| Los límites de intentos interfieren con los tests (todas las peticiones vienen de la misma IP) | Límites por instancia de `createApp`; los tests normales usan límites altos |
| Carreras en la rotación (dos renovaciones a la vez) | `findOneAndUpdate` atómico por el hash, margen de 30 s y renovación compartida en el cliente |
| Bucle de redirecciones entre `/login` y las rutas protegidas | `safeRedirect` excluye `/login`/`/register`; tests de rutas con y sin sesión |
| Perder un borrador del libro al caducar la sesión | `RequireSession` navega en un efecto sin desmontar; test con `useUnsavedChangesGuard` |
| Datos de desarrollo de "Alex" sin email | Índice de email parcial; la semilla los borra |
| La app no funciona en el navegador entre los pasos 3 y 6 | Se implementan seguidos; los tests no dependen de la API |

## 9. Cambios tras la revisión (spec §11, RF-27 a RF-30)

- **Requisitos en dos tiempos (RF-27):** `PasswordRequirements` muestra, con la contraseña vacía, una línea `auth.password.summary`; con texto, la lista actual. Su `id` sigue en el contenedor, así el campo queda descrito por lo que se ve. Sin cambios en `contracts`.
- **Formularios compactos (RF-28):** la pista de `TextField` pasa a `mt-0.5 text-xs`, y los formularios de autenticación y de contraseña a `space-y-4`.
- **Menú de la cuenta (RF-29):** la lógica de `GameMenu` (abrir, foco en la primera opción, flechas, Inicio/Fin, Escape, Tab y clic fuera) se saca a `hooks/useMenu`, que usan `GameMenu` (sin cambiar su comportamiento: sus tests siguen igual) y el nuevo `app/layout/AccountMenu.tsx`. `AccountMenu` va en el `Header` en lugar del saludo: botón "Hola, {nombre}" con `ChevronDown`, `aria-haspopup="menu"` y `aria-expanded`, y un `role="menu"` con "Mi perfil" (navega a `/profile`) y "Cerrar sesión" (`useSession().logout`). El nombre sigue saliendo de `useCurrentUser`.
- **Perfil en tarjetas (RF-30):** `AccountSection` se divide en dos `Card`: "Cuenta" (email y "Cerrar todas las sesiones"; sin "Cerrar sesión") y "Contraseña" (`PasswordCard`: botón "Cambiar contraseña" con `aria-expanded`/`aria-controls` que muestra `ChangePasswordForm`; "Cancelar" lo pliega y vacía; tras el éxito se pliega, el mensaje se anuncia en una región `aria-live` siempre montada en la tarjeta y el foco vuelve al botón). `useAuthForm` gana `reset()`.
- **Textos:** `auth.password.summary`; `app.accountMenu.label` (nombre del menú), `app.accountMenu.profile`, `app.accountMenu.logout`; `profile.account.passwordTitle`, `profile.account.cancel`. Se quita `profile.account.logout`.
- **Verificación:** tests de `PasswordRequirements` (resumen con la contraseña vacía, lista al escribir, descripción del campo), de `useMenu` (a través de los tests de `GameMenu`, que no cambian, más los de `AccountMenu`: abrir con clic, Enter y flecha, recorrer con flechas, Escape devuelve el foco, clic fuera cierra, "Mi perfil" navega, "Cerrar sesión" lleva a `/login`), y del Perfil (sin "Cerrar sesión", dos tarjetas, formulario plegado, Cancelar, éxito). El aspecto y el responsive los revisa el usuario (CA 28, CA 29).
