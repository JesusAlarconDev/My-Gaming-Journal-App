# Investigación: proveedores de datos de videojuegos (para la 012)

- **Fecha:** 2026-12-01
- **Propósito:** elegir el proveedor externo de juegos antes de redactar la spec 012. No es una decisión: la decisión se toma en la spec (y, si se aprueba, en un ADR).
- **Fiabilidad:** los datos de límites y condiciones salen de búsquedas web (foros, wrappers, resúmenes de terceros); varias fuentes se contradicen. **Antes de aprobar el plan hay que comprobarlos en la documentación oficial** (marcados con ⚠️).

## 1. Qué necesita el proyecto

Lo que tiene que dar el proveedor sale del tipo `Game` actual (`packages/contracts/src/schemas/game.ts`) y de la propuesta de `data-model.md` ("Pendiente de confirmar"):

| Necesidad                         | Detalle                                                                                                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Búsqueda por título               | Para "Añadir a mi colección" y para elegir juego al escribir una entrada. Tolerante a mayúsculas/acentos, con resultados rápidos (se busca mientras se teclea). |
| Campos de `Game`                  | `title`, `coverUrl`, `platforms`, `genres`, `releaseYear`, `developer`, `description`.                                                                       |
| Géneros y plataformas con **id**  | Para traducirlos con `t('genre.<id>')` (pendiente desde la 008; ver memoria del proyecto y `data-model.md`).                                                 |
| Idioma                            | La interfaz está en `es` y `en`. Ideal: descripción en el idioma activo; aceptable: inglés, mostrado tal cual.                                              |
| Llamado desde la API              | Ninguna clave en el navegador. La web solo habla con `/api/v1` (regla de arquitectura).                                                                     |
| Coste                             | Proyecto personal / de portafolio: gratis.                                                                                                                  |
| Condiciones compatibles           | Poder guardar en MongoDB los datos de los juegos que el jugador añade (caché), y mostrar la atribución que pida.                                            |
| Tests sin red                     | El proveedor tiene que quedar detrás de una interfaz que los tests sustituyan por uno falso (como hoy el mock).                                             |

## 2. Candidatos

### IGDB (Internet Game Database, de Twitch)

- **Qué pide:** cuenta de Twitch **con verificación en dos pasos**, registrar una aplicación en la consola de desarrolladores de Twitch (Client ID + Client Secret) y pedir un token de aplicación (OAuth2 *client credentials*, `POST https://id.twitch.tv/oauth2/token`). Cada petición lleva `Client-ID` y `Authorization: Bearer`. El token caduca (unos 60 días ⚠️) y hay que renovarlo.
- **Límites:** 4 peticiones por segundo y hasta 8 abiertas a la vez ⚠️; hasta 500 resultados por petición. Sin límite mensual.
- **Coste y condiciones:** gratis para uso no comercial (acuerdo de desarrolladores de Twitch); el uso comercial requiere un acuerdo con IGDB y atribución visible ⚠️. Permite (y prefiere) que se guarden los datos en local ⚠️.
- **API:** un único endpoint `POST` por recurso con un lenguaje propio (Apicalypse: `search "hades"; fields name,cover.image_id,genres.name; limit 10;`). Portadas en `images.igdb.com/igdb/image/upload/t_cover_big/{image_id}.jpg` (tamaños fijos).
- **Datos:** el catálogo más completo y mejor mantenido (lo usan Twitch, Backloggd, Playnite…). Géneros como lista **cerrada** (~23, con id y `slug`), plataformas (~200, con id), compañías con rol (desarrolladora/editora), `first_release_date`, `summary`.
- **Idioma:** casi todo en inglés. Tiene `game_localizations` (títulos y portadas regionales) y `language_supports` (idiomas del juego, no de la ficha), pero **no** descripciones traducidas ⚠️.
- **Encaja:** muy bien. Ids estables para traducir géneros; servidor a servidor, que es justo lo que hace nuestra API.

### RAWG

- **Qué pide:** registrarse y pedir una API key (parámetro `?key=`). Sin OAuth.
- **Límites:** 20 000 peticiones **al mes** en el plan gratuito; plan Business 149 $/mes ⚠️.
- **Coste y condiciones:** gratis para uso personal y para proyectos pequeños; **atribución obligatoria con enlace activo a RAWG** en cada sitio donde se usan sus datos o imágenes; prohibido redistribuir ⚠️. Fuentes contradictorias sobre el uso comercial.
- **API:** REST clásica (`GET /api/games?search=hades`), muy fácil de usar. Imágenes de fondo (no portadas verticales).
- **Datos:** catálogo grande, pero de calidad irregular (descripciones y géneros incompletos en juegos poco conocidos). Géneros con id y `slug`.
- **Idioma:** inglés (hay algo de ruso por su origen); sin parámetro de idioma.
- **Encaja:** bien para empezar rápido, pero el límite mensual se gasta con una búsqueda que consulta al teclear, y la imagen no es una portada (cuadra mal con las polaroid de la Colección).

### Tienda de Steam (`store.steampowered.com/api/appdetails`)

- **Qué pide:** nada (sin clave). **No es una API oficial**: es el endpoint que usa la web de la tienda, sin garantías de estabilidad.
- **Límites:** unas 200 peticiones cada 5 minutos por IP (observado por la comunidad) ⚠️.
- **Datos:** solo juegos de Steam (sin consolas ni juegos antiguos). No tiene búsqueda propiamente dicha (hay que usar la lista de apps o el buscador de la tienda).
- **Idioma:** **sí**: parámetro `l=spanish` / `l=english`; descripciones y géneros traducidos.
- **Encaja:** como complemento para las descripciones en español, no como proveedor principal.

### Otros (descartados)

| Proveedor    | Motivo                                                                                                    |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| Giant Bomb   | Solo uso no comercial, API y futuro de la web inciertos; catálogo menos completo que IGDB.               |
| MobyGames    | API gratis solo sin ánimo de lucro, con límites muy bajos; orientada a ficha histórica, no a búsqueda rápida. |
| TheGamesDB   | Clave pedida a mano y 1 000–1 500 peticiones por clave ⚠️; pensado para emuladores y frontends retro.     |
| Wikidata     | Gratis y multilingüe, pero los datos de juegos son irregulares y las consultas SPARQL son lentas para búsqueda al teclear. |

## 3. Comparativa

| Criterio                    | IGDB                         | RAWG                          | Steam (tienda)            |
| --------------------------- | ---------------------------- | ----------------------------- | ------------------------- |
| Registro                    | Twitch + 2FA + app           | Email + key                   | Ninguno                   |
| Autenticación               | OAuth2 client credentials    | `?key=`                       | Ninguna                   |
| Límite                      | 4 req/s, sin tope mensual    | 20 000 req/mes                | ~200 req/5 min            |
| Cobertura                   | Todas las plataformas        | Todas las plataformas         | Solo Steam                |
| Portada vertical            | Sí                           | No (imagen de fondo)          | Sí (cápsulas)             |
| Géneros con id estable      | Sí (lista cerrada)           | Sí                            | Sí                        |
| Descripción en español      | No                           | No                            | Sí                        |
| Atribución                  | Visible (si comercial) ⚠️    | Obligatoria, con enlace       | —                         |
| Estabilidad                 | API oficial, versionada (v4) | API oficial                   | No oficial                |

## 4. Recomendación

**IGDB como proveedor único**, consultado solo desde la API:

1. **Calidad y encaje:** es el catálogo más completo, con portadas verticales (las polaroid), géneros y plataformas con id (resuelve la traducción pendiente desde la 008) y sin tope mensual.
2. **Seguridad:** el Client Secret vive en `apps/api/.env` (`IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET`), validado por `config/env.ts`, igual que `JWT_SECRET`. El navegador nunca ve ni la clave ni IGDB.
3. **Arquitectura:** un puerto `GameCatalogProvider` en la API (`search(query, locale)`, `getById(id)`) con un adaptador IGDB y uno falso para los tests (que nunca usan la red, como hasta ahora). El adaptador gestiona el token de aplicación (pedirlo, guardarlo en memoria y renovarlo al caducar o ante un 401) y respeta los 4 req/s con una cola sencilla.
4. **Caché:** al añadir un juego a la colección se guardan sus datos en MongoDB (con `providerId` y fecha de actualización), así la Colección y el Diario no dependen de IGDB ni de su límite. La búsqueda sí va en vivo (con *debounce* en la web y quizá una caché corta en la API).
5. **Idioma:** géneros y plataformas se traducen en la web por id (`t('genre.<slug>')`, con el nombre de IGDB si falta la traducción); la descripción se muestra en inglés. Añadir Steam para descripciones en español puede ser una feature posterior, no la 012.
6. **Atribución:** aunque el uso sea no comercial, mostrar "Datos de IGDB.com" con enlace (p. ej. en la ficha del juego y en la búsqueda). Es barato y evita problemas.

**Alternativa:** RAWG, si el registro en Twitch resulta un obstáculo. Es más simple de integrar, pero obliga a la atribución con enlace, su imagen no es una portada y 20 000 peticiones al mes se agotan con búsqueda al teclear (habría que buscar solo al enviar o cachear más).

## 5. Qué tendrá que hacer el usuario (si se elige IGDB)

1. Activar la verificación en dos pasos en una cuenta de Twitch.
2. Registrar una aplicación en <https://dev.twitch.tv/console/apps> (categoría "Application Integration", URL de redirección `http://localhost` — no se usa).
3. Copiar el Client ID y generar un Client Secret en `apps/api/.env` (nunca en el repositorio; se añadirán a `.env.example` sin valor).

## 6. Preguntas para la spec 012 (se resuelven en Clarify)

- ¿Se adopta el modelo **catálogo común / mi colección** propuesto en `data-model.md`? (Afecta a `Game`, a la semilla y a la Colección.)
- ¿Qué pasa con los juegos creados por título que no están en IGDB? (Propuesta: siguen existiendo, sin `providerId`.)
- ¿Y con los juegos ya guardados (semilla y cuentas existentes)? ¿Se enlazan con IGDB, se migran o se dejan como juegos propios?
- ¿Se actualizan los datos guardados de un juego (p. ej. al abrir su ficha si tienen más de N días) o se quedan como estaban al añadirlo?
- ¿Búsqueda al teclear o al enviar?
- ¿Dónde va la atribución?
- Confirmar en la documentación oficial los puntos marcados con ⚠️.

## Fuentes

- IGDB: [Commercial use of IGDB API (foro de Twitch)](https://discuss.dev.twitch.com/t/commercial-use-of-igdb-api/23567), [IGDB, authentication and tokens](https://discuss.dev.twitch.com/t/igdb-authentication-and-tokens-need-server-app/28394), [igdb-api-node](https://github.com/igdb/igdb-api-node), [IGDB en apis.io](https://apis.io/providers/igdb/), [reglas de IGDB en apis.io](https://apis.io/rules/igdb/igdb-rules/), [igdb-atlas (README)](https://docs.rs/crate/igdb-atlas/latest/source/README.md), [Localization (guía de contribución de IGDB)](https://cf-workers-proxy-9e9.pages.dev/twitchtv/igdb-contribution-guidelines/wiki/Localization), [IGDB en Wikipedia](https://en.wikipedia.org/wiki/IGDB). Documentación oficial a revisar: <https://api-docs.igdb.com>.
- RAWG: [Términos de la API](https://rawg.io/tos_api), [documentación](https://rawg.io/apidocs), [Don't Lose Your Access to RAWG API](https://medium.com/rawg/dont-lose-your-access-to-rawg-api-df46eca95090), [Best Free Gaming APIs](https://apibouncer.com/guides/best-free-game-apis).
- Steam: [Four undocumented Steam Store API behaviors](https://dev.to/morinaga/four-undocumented-steam-store-api-behaviors-every-game-directory-builder-should-know-3f63), [steamworks-api-simplified](https://github.com/yilmaz-games/steamworks-api-simplified), [steam-go](https://pkg.go.dev/github.com/Jleagle/steam-go/steamapi), [Steamworks Web API](https://partner.steamgames.com/doc/webapi_overview).
- Otros: [MobyGames API](https://mobygames.com/info/api), [Giant Bomb: paid application violate ToS](https://www.giantbomb.com/forums/api-developers-3017/paid-application-violate-tos-1444971/), [TheGamesDB en apis.io](https://apis.io/providers/thegamesdb/).
