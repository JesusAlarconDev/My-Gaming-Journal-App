# Game Journal — Product Requirements Document

**Versión:** 1.0
**Estado:** Aprobado
**Tipo:** Personal Web Application

## 0. Decisiones de producto confirmadas

| Tema | Decisión |
|---|---|
| Stack | MERN: React + TypeScript + Vite, Tailwind, Node + Express + TypeScript, MongoDB + Mongoose |
| Arquitectura | Monorepo, Modular Monolith |
| Estrategia | Frontend-first con datos mock (ver ADR-001, cerrada en la 010: la web ya usa la API) |
| Entradas | Una entrada por videojuego, editable |
| Autenticación | Posterior (fase 3) |
| Idioma de la UI | Español e inglés, con textos centralizados. El selector está implementado en la feature 008, en el perfil; sin elección, se sigue el idioma del navegador (inglés si no es español ni inglés) |
| Iconos | `lucide-react` |
| Navegación móvil | Barra inferior |
| Estados de juego | Playing, Completed, Backlog, Abandoned, On Hold |
| Tipografías y portadas placeholder | Fraunces, DM Sans y Caveat (vía `@fontsource`) y portadas locales en SVG |
| Proveedor de datos de videojuegos | IGDB, consultado solo desde la API (feature 012, ADR-005) |
| Relación Collection ↔ Journal | Navegación cerrada en la 004: desde la Colección se escribe la entrada de un juego sin entrada o se abre la que ya tiene. Desde la 012, la Colección son los juegos que el jugador añade (del catálogo o por título), tengan o no entrada; escribir en el diario sobre un juego del catálogo lo añade solo |

## 1. Visión del producto

Game Journal es un diario personal de videojuegos que permite registrar, organizar y recordar las experiencias vividas en diferentes juegos.

Su propuesta combina tres conceptos:

- Diario personal de videojuegos.
- Colección y seguimiento de juegos.
- Sistema personalizado de descubrimiento y recomendaciones.

La aplicación debe sentirse como un cuaderno personal donde cada videojuego representa una experiencia que merece ser recordada.

## 2. Problema que resuelve

Las plataformas tradicionales de seguimiento de videojuegos se concentran principalmente en estadísticas, colecciones y valoraciones.

Game Journal busca ofrecer una experiencia más personal:

- Recordar qué juegos has jugado.
- Guardar lo que sentiste y pensaste sobre ellos.
- Conservar capturas y momentos favoritos.
- Comprender progresivamente tus preferencias.
- Descubrir juegos que realmente coincidan con tus gustos.

## 3. Público objetivo

Jugadores que disfrutan descubrir videojuegos, registrar sus experiencias y recordar los mundos que han explorado.

El producto prioriza inicialmente una experiencia individual y personal. Las funcionalidades sociales no forman parte del MVP.

## 4. Objetivos del MVP

1. Permitir registrar videojuegos en un diario personal.
2. Permitir valorar y escribir reseñas.
3. Guardar capturas e imágenes asociadas a cada experiencia.
4. Organizar juegos según su estado.
5. Ofrecer una interfaz cozy, intuitiva y visualmente memorable.
6. Establecer las bases de datos necesarias para construir un recomendador personalizado posteriormente.

## 5. Funcionalidades principales

### 5.1. Journal

Diario principal estilo libro donde se muestran las experiencias registradas: se abre por la portada, cada entrada ocupa una doble página y se escribe y edita con el lápiz.

Cada entrada debe contener:

- Videojuego.
- Calificación de 1 a 5 estrellas.
- Reseña personal.
- Fecha de registro.
- Tiempo jugado (opcional).
- Estado del juego.
- Qué gustó y qué no (texto libre).
- Capturas e imágenes.
- Valoraciones por categoría (Jugabilidad, Historia, Música, Gráficos).

La feature 007 añade al libro del diario un **índice**: al abrir la portada se llega a él, con los juegos que tienen entrada en el orden del libro, y desde cada uno se va a su entrada. Desde el índice se ponen **marcapáginas** (8 como mucho), con estilo y color a elegir: sobresalen del libro con el título del juego, llevan a su entrada (también con el libro cerrado) y la entrada marcada muestra el resto de la cinta. En el teléfono se ven 6 pestañas como mucho, contando la del índice. Las entradas nuevas se siguen empezando con el lápiz.

Una entrada se puede eliminar y deshacer (005).

La feature 013 permite subir **hasta 3 capturas** por entrada (JPEG, PNG o WebP; se pueden elegir imágenes de hasta 50 MB, y las que pasan de 4 MB o de 25 megapíxeles se reducen antes de subirse). Al escribir o editar se ven los 3 huecos, y cada captura se puede quitar, con confirmación. Al leer se muestran solo las subidas, y cada una se abre en grande y se recorre con flechas. Se guardan en Cloudinary con direcciones firmadas (ADR-006).

### 5.2. Game Collection

Colección de videojuegos del usuario: los que añade desde el catálogo (IGDB, feature 012) y los que crea escribiendo su título, tengan o no entrada en el diario. Una cuenta nueva empieza vacía y la Colección invita a buscar. La Colección tiene un buscador del catálogo, con la ficha de cada juego y "Añadir a mi colección".

Cada juego muestra el estado de su entrada:

- Playing.
- Completed.
- Backlog.
- Abandoned.
- On Hold.

Los juegos sin entrada aparecen como "Sin entrada".

La Colección permite:

- Buscar por título, filtrar por estado y por género, y ordenar por título, valoración o más recientes. La búsqueda, los filtros y el orden quedan en la dirección, así que al volver se encuentra la misma vista.
- Escribir la entrada de un juego que aún no la tiene, o abrir en el diario la que ya tiene.
- Abrir la ficha del juego (5.3).
- Quitar un juego de la colección, junto con su entrada si la tiene, con confirmación y la opción de deshacerlo durante unos segundos (el juego sigue en el catálogo).
- Buscar en el catálogo y añadir juegos (012). Solo juegos principales, con remakes y remasterizaciones.

### 5.3. Game Details

Información general de cada videojuego:

- Nombre.
- Portada.
- Descripción.
- Géneros.
- Plataformas.
- Fecha de lanzamiento.
- Desarrollador.

La feature 006 creó la ficha del juego (`/collection/:gameId`). Desde ella se va a la entrada del juego en el diario (o se escribe) y se puede quitar el juego. Se abre desde la Colección y desde el título de una entrada en el diario.

La feature 012 toma los datos de **IGDB** (ADR-005). La ficha muestra, cuando el catálogo los tiene: fecha completa, descripción e historia (en inglés), géneros, temas y modos (traducidos), plataformas, desarrolladoras y editoras, franquicia, notas, clasificación por edades, tiempo para terminarlo, capturas, tráileres, enlaces a tiendas, DLC y juegos similares. Un juego que todavía no está en la colección tiene su ficha en `/collection/catalog/:igdbId`. La atribución a IGDB está en el pie de la app.

### 5.4. My Taste

Sección destinada a representar los gustos del usuario.

En futuras iteraciones deberá mostrar:

- Géneros favoritos.
- Temáticas preferidas.
- Mecánicas favoritas.
- Preferencias narrativas.
- Características que suele valorar positivamente.
- Características que suele evitar.

### 5.5. Recommendations

Sistema de recomendaciones personalizado.

Su objetivo es recomendar videojuegos basándose en:

- Juegos valorados positivamente.
- Reseñas personales.
- Aspectos favoritos.
- Géneros y características de videojuegos.
- Historial de juegos registrados.

Las recomendaciones deberán explicar por qué un videojuego podría gustarle al usuario.

Esta funcionalidad se desarrollará después del MVP.

### 5.6. Tus datos (respaldo)

La feature 014 añade al Perfil un **respaldo** de los datos del jugador: descarga un archivo JSON con sus juegos, entradas y marcapáginas (sin capturas, sin idioma y sin datos de la cuenta) y puede volver a subirlo, en su cuenta o en otra. Restaurar **solo añade lo que falta**: no duplica juegos, conserva las entradas que ya hay y no cambia nada; al terminar dice qué se añadió y qué se omitió.

## 6. Experiencia visual

Dirección artística:

**Cozy + Nostalgic + Scrapbook + Gaming.**

Características:

- Apariencia de cuaderno digital.
- Texturas de papel sutiles.
- Tarjetas inspiradas en fotografías Polaroid.
- Stickers y elementos decorativos.
- Tipografía editorial combinada con tipografía moderna.
- Animaciones suaves.
- Paleta de colores cálidos y desaturados.

Colores de referencia:

- Warm Cream.
- Paper White.
- Dark Cocoa / Warm Brown.
- Sage Green.
- Dusty Rose / Dusty Pink.
- Muted Orange / Soft Orange.
- Muted Blue (acento secundario, confirmado).

Idioma: la interfaz está disponible en español e inglés. Los textos se centralizan desde el inicio; la feature 008 añade el selector en el perfil, guardado como preferencia del usuario. Los datos de ejemplo y el contenido que escribe el usuario no se traducen.

La experiencia debe priorizar legibilidad, accesibilidad y facilidad de navegación. Las animaciones no deben entorpecer el uso.

## 7. Alcance del MVP

Incluido (Fases 1 y 2, ya implementado con datos mock):

- Estructura general de la aplicación.
- Navegación.
- Dashboard inicial.
- Journal.
- Colección de videojuegos.
- Búsqueda y selección de juegos (sobre el catálogo mock).
- Creación y edición de entradas.
- Valoraciones.
- Reseñas.
- Estados de videojuegos.
- Diseño responsive.

Incluido (Fase 3):

- Persistencia en MongoDB a través de la API (hecho: 009 y 010).
- Autenticación (hecho: 011; cuentas con email y contraseña, JWT y refresh token en cookie, ADR-004).
- Integración con un proveedor externo de videojuegos (hecho: 012; IGDB, ADR-005; la cuenta de demostración empieza sin juegos).
- Respaldo de los datos: descargarlos en un archivo y restaurarlos añadiendo lo que falta (014, ampliación tras el MVP).
- Subida y almacenamiento de capturas de cada entrada (objetivo 3; hecho: 013; Cloudinary con direcciones firmadas, ADR-006; hasta 3 por entrada).

No incluido inicialmente:

- Recomendaciones mediante IA.
- Embeddings.
- Collaborative filtering.
- Funcionalidades sociales.
- Aplicación móvil nativa.
- Integración con plataformas de gaming para sincronización automática.

### Entrega por fases

El MVP se entrega por fases. Cada feature tiene su spec en `specs/features/NNN-nombre/`.

| Fase | Objetivo | Features | Estado |
|---|---|---|---|
| 0 — Foundation | Documentación de base: PRD, constitución, arquitectura, modelo de datos y ADR | — | Completada |
| 1 — Frontend Foundation | Monorepo, Design System, navegación y vistas con datos mock | 001 App Shell & Design System | Completada |
| 2 — Core Journal Experience | Diario y Colección completos con datos mock y persistencia local (ADR-002) | 002 Journal Book, 003 Create/Edit Entries, 004 Collection Navigation, 005 Delete Entries/Games, 006 Game Details, 007 Journal Index & Bookmarks, 008 Language Selector | Completada |
| 3 — Backend Integration | API Express, persistencia en MongoDB, autenticación, proveedor de juegos y capturas | 009 base del backend (`apps/api` con MongoDB, con un usuario fijo; ADR-003), 010 conectar el frontend a la API, 011 autenticación, 012 proveedor externo de juegos, 013 subida de capturas; ampliación: 014 respaldo de los datos | MVP completado (009 a 013); 014 en curso |
| 4 — Personalized Discovery | My Taste y recomendaciones | Por definir | Después del MVP |

Condiciones para pasar de fase:

- **De la 2 a la 3:** el ADR del backend (ADR-003) aprobado y la spec 009 aprobada (ADR-001).
- **Fin de la Fase 3 = MVP completo:** los indicadores de éxito (§8) se cumplen con los datos guardados en MongoDB, el usuario se identifica y puede subir capturas a sus entradas.
- **De la 3 a la 4:** el MVP está cerrado.

El orden de las features de la Fase 3 está decidido. Su contenido se fija en la spec de cada una, que debe aprobarse antes de implementarla.

## 8. Indicadores de éxito

- Un usuario puede registrar y editar una entrada sin dificultad.
- Puede consultar su colección y filtrar sus juegos.
- Las entradas conservan correctamente sus valoraciones y reseñas.
- La experiencia es usable en escritorio y dispositivos móviles.
- La arquitectura permite añadir nuevas funcionalidades sin modificar innecesariamente las existentes.

## 9. Principios del producto

1. El diario es el corazón de la aplicación.
2. La experiencia personal tiene prioridad sobre las estadísticas.
3. Registrar un juego debe ser rápido y sencillo.
4. Las recomendaciones deben basarse en preferencias reales.
5. La aplicación debe evolucionar progresivamente.
6. Evitar complejidad innecesaria durante el MVP.
