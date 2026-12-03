# ADR-005 — Catálogo de juegos con IGDB

- **Estado:** Aprobada (junto con la spec 012)
- **Fecha:** 2026-12-02
- **Resuelve:** `architecture.md` §6 #4 (proveedor de datos de juegos)

## Contexto

Desde la 011 cada jugador tiene sus propios juegos y una cuenta nueva empieza vacía: la única forma de crear un juego es escribir su título en el Diario. El PRD pide una ficha con descripción, géneros, plataformas, fecha y desarrollador, y la Colección necesita de dónde crecer. La investigación (`specs/research/012-game-data-providers.md`) comparó IGDB, RAWG, la tienda de Steam y otros.

## Decisión

1. **Proveedor: IGDB** (de Twitch), con una aplicación registrada y autenticación OAuth2 de aplicación (*client credentials*). `IGDB_CLIENT_ID` e `IGDB_CLIENT_SECRET` viven solo en `apps/api/.env`.
2. **Solo la API habla con IGDB.** El navegador usa `/api/v1/catalog` y `/api/v1/games`; ninguna clave ni token llega a la web. IGDB, además, no acepta peticiones desde el navegador.
3. **Puerto y adaptador.** La API conoce una interfaz `GameCatalogProvider` (buscar y leer un juego). Hay un adaptador de IGDB y un proveedor falso para los tests, que nunca usan la red.
4. **Búsqueda en vivo, colección guardada.** La búsqueda y la ficha de un juego que no está en la colección consultan IGDB. Al **añadir** un juego, la API guarda una **copia** de sus datos en el juego del jugador; la Colección y el Diario leen la copia y funcionan aunque IGDB no responda. Al abrir la ficha de un juego con una copia de más de 7 días, se actualiza; si falla, se muestra la copia.
5. **Respeto de los límites de IGDB** (4 peticiones por segundo, 8 abiertas) con una cola propia en el adaptador, y un límite de búsquedas por jugador en la API.
6. **Solo juegos principales** (con remakes, remasterizaciones y juegos ampliados). DLC y expansiones se muestran como información en la ficha. Además, solo **videojuegos ya publicados**: IGDB lista como juegos maquinitas LCD, consolas "plug & play", juguetes educativos y discos DVD/Blu-ray, y el adaptador los descarta por plataforma (comprobado con la API real, 2026-12-02).
7. **Géneros, temas y modos con identificador** (el `slug` de IGDB), traducidos en la web. Las descripciones se muestran en inglés.
8. **Juegos propios** (por título) siguen existiendo para lo que no esté en IGDB. Los de IGDB son únicos por su id; los propios, por título entre sí.
9. **Condiciones de uso:** IGDB es gratis para uso **no comercial** (acuerdo de desarrolladores de Twitch). La app muestra la atribución a IGDB.com en el pie. Si el proyecto pasa a ser comercial, hay que pedir un acuerdo a IGDB antes.

## Alternativas descartadas

- **RAWG:** más simple de integrar, pero con tope mensual, atribución obligatoria y sin portadas verticales.
- **Tienda de Steam:** tiene textos en español, pero no es una API oficial y solo cubre Steam. Podría complementar las descripciones en una feature posterior.
- **Giant Bomb, MobyGames, TheGamesDB, Wikidata:** límites, condiciones o calidad de datos insuficientes.
- **Copiar el catálogo entero en nuestra base:** innecesario para un diario personal.

## Consecuencias

- Dos variables de entorno obligatorias más; sin ellas la API no arranca.
- Un código de error nuevo, `provider_unavailable` (503).
- `Game` cambia: `source`, `igdbId?`, etiquetas en los géneros y los datos de la ficha en `details`. Los juegos anteriores se leen tal cual, sin migración.
- La semilla deja de cargar juegos de ejemplo (la cuenta demo empieza vacía) y desaparece la importación de la web desde la semilla (excepción temporal de la 009).
- Sin dependencias nuevas: `fetch` de Node.
- La documentación de IGDB deja obsoletos algunos campos con el tiempo: las consultas están en un solo sitio y se prueban.
