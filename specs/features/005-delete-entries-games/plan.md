# 005 — Eliminar entradas y juegos · Plan

- **Estado:** Implementado

## 1. Enfoque

Construir de abajo arriba y de lo puro a lo visual, como en la 003: primero el servicio (que decide qué se puede eliminar y deshacer), después la lógica y los hooks compartidos, después las piezas de interfaz, y al final las dos integraciones (libro y Colección). El libro y la Colección siguen funcionando durante todo el proceso: eliminar se añade como una acción más.

1. **Servicios y errores:** `deleteEntry`, `restoreEntry`, `deleteGame`, `restoreGame`, el código de error nuevo, el almacén del mock (con los juegos de ejemplo eliminados en la instantánea y una papelera en memoria) y sus tests.
2. **Lógica pura (`lib/`):** qué página muestra el libro tras eliminar y a qué tarjeta va el foco tras eliminar un juego.
3. **Hooks:** acciones de escritura ampliadas, temporizador del aviso, estado del aviso y el flujo "confirmar → eliminar → recargar → ofrecer deshacer".
4. **Piezas de interfaz y estilos:** botón de peligro, `ConfirmDialog` destructivo, `UndoNotice`, textos.
5. **Libro:** papelera, confirmación, posición tras eliminar y tras deshacer.
6. **Colección:** hueco de menú en `PolaroidCard`, `GameMenu`, confirmación, foco y deshacer.
7. **Perfil, documentación y verificación final.**

Sin cambios en `packages/contracts`, rutas ni dependencias. No se escribe ninguna animación nueva (eliminar y deshacer no animan; el aviso aparece sin movimiento).

## 2. Cambios por área

### 2.1 Contratos

**Ninguno.** `Game` y `JournalEntry` no cambian. Los nuevos resultados de servicio son `void`, `Game` y `JournalEntry`, que ya existen.

### 2.2 Servicios (`apps/web/src/services/`)

**`types.ts`**

```ts
interface GameService {
  /** Removes the game and, in the same operation, its entry if it has one. `not_found` for an unknown game. */
  deleteGame(id: string): Promise<void>;
  /** Brings back a game removed in this session, with its entry. `not_found` if there is nothing to restore. */
  restoreGame(id: string): Promise<Game>;
}
interface JournalService {
  /** Removes the entry; its game stays. `not_found` for an unknown entry. */
  deleteEntry(id: string): Promise<void>;
  /** Brings back an entry removed in this session, as it was. */
  restoreEntry(id: string): Promise<JournalEntry>;
}
```

- **Restaurar por `id`, no con una copia.** La vista solo guarda el `id` y la función de deshacer; el servicio es quien conserva lo eliminado. En el mock es una papelera en memoria; con backend será un borrado lógico con un endpoint de restaurar. La interfaz no cambia entre una y otra.
- `SandboxService` no cambia: `resetSampleData` también vacía la papelera y los juegos de ejemplo eliminados.

**`errors.ts`:** nuevo código `duplicate_game` (se intenta restaurar un juego cuyo título ya existe porque se creó otro después). Los demás casos reutilizan `not_found` y `duplicate_entry`.

**`mock/store.ts`**

- La instantánea gana un campo **opcional** `removedGameIds: string[]` (los juegos de ejemplo eliminados). **No sube `STORAGE_VERSION`**: una instantánea sin el campo equivale a "ninguno eliminado", así que el diario que el usuario ya tiene guardado sigue legible. Si el campo existe pero no es una lista de textos, se trata como una instantánea ilegible (se ignora, como hoy).
- `games()` devuelve el catálogo **sin** los eliminados, seguido de los propios.
- Nuevas operaciones: `removeEntry(id)`, `removeGame(id)` (quita el juego —de ejemplo o propio— y su entrada en una sola escritura), `restoreEntry(id)`, `restoreGame(id)`, más `trashedEntry(id)` / `trashedGame(id)` para que el servicio compruebe los conflictos **antes** de confirmar.
- La **papelera** (`Map` de lo eliminado, con su entrada) vive solo en memoria y no se guarda en `localStorage`: al recargar el aviso ya no existe y la eliminación es definitiva (spec RF-9). `reset()` la vacía y vuelve a cero `removedGameIds`.
- Cada operación hace un solo `save()`, así que la cascada y su deshacer son atómicos. Con un almacenamiento que falla, `persistent()` pasa a `false` y todo sigue en memoria, como hoy.

**`mock/index.ts`**

| Operación            | Comportamiento                                                                                                                                                                                                                         |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deleteEntry(id)`    | `not_found` si no existe; si existe la mueve a la papelera                                                                                                                                                                             |
| `restoreEntry(id)`   | `not_found` si no está en la papelera o su juego ya no existe; `duplicate_entry` si el juego ya tiene otra entrada; si no, la devuelve tal cual (`id`, `loggedAt`, imágenes…)                                                          |
| `deleteGame(id)`     | `not_found` si no existe; quita el juego y su entrada                                                                                                                                                                                  |
| `restoreGame(id)`    | `not_found` si no está en la papelera; `duplicate_game` si hoy existe un juego con ese título (normalizado, como `createGame`); si no, devuelve el juego y su entrada. Un juego de ejemplo vuelve a ser el de ejemplo (sale de `removedGameIds`) |
| `createGame(title)`  | Sin cambios: como `games()` ya no incluye el eliminado, un título de ejemplo eliminado crea un juego propio nuevo                                                                                                                      |

### 2.3 Lógica pura (`apps/web/src/lib/`)

- **`book.ts` → `positionAfterRemoval(removedIndex, remaining)`:** la página que muestra el libro tras eliminar: la entrada anterior (`removedIndex - 1`), o la primera si se eliminó la primera, y `START_POSITION` si no queda ninguna. Siempre `side: 'first'`.
- **`removal.ts` (nuevo) → `neighbourId(ids, removedId)`:** el `id` al que va el foco tras eliminar una tarjeta: el siguiente de la lista visible, o el anterior si era el último, o `undefined`. Trabaja sobre la lista **visible** (filtrada y ordenada).
- **`removal.ts` → `undoFailureKey(error)`:** de un error de servicio al texto que se muestra (`duplicate_entry`, `duplicate_game`, `not_found`, otro). Devuelve la clave de i18n; no lleva texto.

### 2.4 Hooks (`apps/web/src/hooks/`)

| Hook                              | Responsabilidad                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useJournalActions` (cambia)      | Gana `deleteEntry`, `restoreEntry`, `deleteGame`, `restoreGame` (los componentes siguen sin importar `services`)                                                                                                                                                                                                                                                              |
| `useDismissTimer` (nuevo)         | `useDismissTimer(ms, onExpire)` → manejadores `onMouseEnter/Leave` y `onFocus/Blur` para el contenedor. Cuenta `ms` (10 000); mientras hay puntero o foco encima está en pausa, y al retirarlos **vuelve a empezar la cuenta completa**. Se limpia al desmontar                                                                                                                  |
| `useUndoNotice` (nuevo)           | Guarda **un solo aviso** (`undo` con mensaje y acción, `error` o `info`). `offerUndo(message, undo)`, `fail(message)`, `announce(message)` y `dismiss()`. Un aviso nuevo sustituye al anterior (que pasa a ser definitivo). Vive en la vista, así que al cambiar de vista o recargar desaparece sin código adicional                                                              |
| `useRemoval` (nuevo)              | El flujo común. `run({ remove, restore, removedMessage, restoredMessage, afterRemove?, afterRestore? })`: (1) llama a `remove`, (2) recarga los datos con `reload()`, (3) llama a `afterRemove`, (4) ofrece el aviso con "Deshacer". La función de deshacer llama a `restore`, recarga, llama a `afterRestore` y anuncia `restoredMessage`. Un `ref` evita ejecutar dos veces con doble clic; `busy` dice si hay una en curso. Un fallo no cambia nada: llama a `fail(...)` y se puede reintentar |

`useRemoval` recibe `reload` (el de `useLibrary`, que no pasa por `loading`) para que el libro y la Colección no se desmonten. Si al deshacer el servicio rechaza, el aviso pasa a `error` con `undoFailureKey` y no se pierde ni se duplica nada.

### 2.5 Componentes

**Cambios en lo existente**

| Pieza                                              | Cambio                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `components/ui/Button.tsx`                         | Nueva variante `danger`: `bg-rose-deep text-paper hover:bg-cocoa` (usa tokens existentes)                                                                                                                                                                                                                                                              |
| `components/ui/ConfirmDialog.tsx`                  | Nuevas props opcionales: `destructive` (el botón que pierde algo usa `danger`) y `busy` (el botón de confirmar queda con `aria-disabled`, no reacciona y se ignoran Esc y "Cancelar" hasta terminar). El foco inicial sigue en "Cancelar" y vuelve al origen al cerrar                                                                                       |
| `components/ui/PolaroidCard.tsx`                   | Nueva prop `menu?: ReactNode`: un hueco en la esquina superior derecha de la foto. La tarjeta solo lo coloca (`absolute`), como ya hace con `action`                                                                                                                                                                                                      |
| `features/journal/JournalBook.tsx`                 | Papelera, confirmación, aviso y posición tras eliminar y deshacer (ver abajo). Una prop nueva: `onChanged` (recarga los datos tras eliminar o deshacer; `JournalPage` pasa el mismo callback que `onSaved`)                                                                                                                                                  |
| `features/collection/CollectionPage.tsx`           | Pasa `reload` a `CollectionView`; cada tarjeta lleva `menu={<GameMenu …/>}`; gestiona la confirmación, el aviso y el foco                                                                                                                                                                                                                              |
| `features/profile/ProfilePage.tsx` y `lib/i18n/es.ts` | El texto de confirmación de "Restaurar datos de ejemplo" menciona que también se recuperan los juegos eliminados                                                                                                                                                                                                                                            |

**Piezas nuevas**

| Pieza                                  | Responsabilidad                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `components/ui/UndoNotice.tsx`         | La región del aviso: un contenedor `aria-live="polite"` **siempre montado** (para que el cambio se anuncie) y, cuando hay aviso, el texto, el botón "Deshacer" (solo en `undo`; `aria-disabled` mientras deshace) y un botón de cerrar. Aspecto `bg-cocoa text-paper` (par ya comprobado), fijo abajo, **sin tapar** la barra inferior ni el lápiz flotante (ver 2.7). Usa `useDismissTimer`. Los avisos `error` usan `role="alert"`. Sin animación de entrada |
| `features/journal/RemoveEntryButton.tsx` | La papelera: `BookIconButton` con `Trash2` y nombre "Eliminar esta entrada". Junto a `EditPencil`                                                                                                                                                                                                                                                                                                                                                                     |
| `features/collection/GameMenu.tsx`     | El botón "⋯" (`aria-haspopup="menu"`, `aria-expanded`, nombre "Más acciones de {título}") y su menú con "Eliminar juego" (`role="menu"` / `menuitem`). Intro, Espacio y flecha abajo abren y llevan el foco al primer elemento; flechas mueven; Esc cierra y devuelve el foco al "⋯"; Tab o un clic fuera lo cierran. Un solo menú abierto a la vez. Es de `features/collection/` porque tiene un solo uso (constitución §1.5) |

**`JournalBook` — eliminar.** Se aprovechan los mecanismos de la 003 y la 004 en lugar de crear otros nuevos:

- La papelera solo se pinta con `mode === 'reading' && item` (igual que `EditPencil`), en `top-3 right-31`, a la izquierda del lápiz. Mientras anima o hay un diálogo abierto se ignora.
- Pulsarla abre `ConfirmDialog` (`destructive`) con el título de la entrada. Al confirmar, `useRemoval.run` elimina, recarga y, **con el diálogo aún abierto y `busy`**, espera a tener los datos nuevos; así el cambio se ve de una vez y no se enseña un instante la entrada borrada.
- Después, en el mismo lote de estado: se cierra el diálogo, `setPosition(positionAfterRemoval(index, items.length - 1))` y se incrementa `headingFocus` (el foco va al `h2` de la entrada mostrada, o al grupo del libro si queda vacío). Sin `PageTurnOverlay` (la spec pide no animar).
- Sin entradas el libro sigue abierto y muestra `BlankSpread`, que es el estado vacío de la 002 con el libro abierto.
- **Deshacer entrada:** reutiliza el mecanismo `pendingEntryId` (que ya espera a que la lista recargada contenga la entrada y entonces coloca la posición, anuncia y mueve el foco), generalizado a `{ id, announcement }`: guardar anuncia "Entrada guardada"; deshacer anuncia "Entrada restaurada". El deshacer pasa por `editing.guard`, así que si el usuario empezó a escribir otra cosa se le pide la confirmación de cambios sin guardar de la 003 antes de llevar el libro a la entrada restaurada.

**`CollectionPage` — eliminar.**

- El `li` de cada tarjeta lleva `data-game-id` y `relative`; con el menú abierto sube de `z-index` (`has-[[aria-expanded=true]]:z-30`), porque las tarjetas inclinadas o elevadas crean su propio contexto de apilamiento.
- Elegir "Eliminar juego" cierra el menú y abre `ConfirmDialog` (`destructive`). El texto cambia según `entry` (con o sin entrada) y según sea de ejemplo o propio. Para saber si es de ejemplo se compara con `game.id` frente a la convención de los ids propios (`game-custom-…` de `newId`); ver Decisiones.
- `useRemoval.run` elimina, recarga y calcula `neighbourId` sobre `view.results` **antes** de recargar; tras la recarga un efecto enfoca `[data-game-id="…"] a`, o la búsqueda / el `EmptyState` si no queda tarjeta.
- Al deshacer, si la tarjeta restaurada está visible según los filtros, el foco va a su acción principal.
- El contador "N de M juegos" ya es una región `aria-live="polite"` (004); el anuncio de la eliminación sale del aviso, no del contador.

### 2.6 Rutas y URL

Sin rutas nuevas. Los parámetros de `/collection` de la 004 no cambian: el género que deja de existir lo ignora `parseCollectionQuery`, y reaparece al deshacer.

### 2.7 Textos (`lib/i18n/es.ts`)

Los nombres definitivos se fijan en las tareas. Grupos nuevos o ampliados:

- `book.remove`: nombre de la papelera, título y descripción de la confirmación (qué se pierde, que el juego sigue en la Colección, que se puede deshacer), botones "Eliminar entrada" / "Cancelar", "Entrada eliminada: {title}", "Entrada restaurada: {title}" y el error de eliminar.
- `collection.remove`: "Más acciones de {title}", "Eliminar juego", confirmaciones (sin entrada; con entrada; juego de ejemplo: "puedes recuperarlo con Restaurar datos de ejemplo"), "«{title}» eliminado de tu Colección" y su variante con entrada, "«{title}» restaurado en tu Colección" y su variante, y el error de eliminar.
- `undo`: "Deshacer", "Cerrar aviso" y los motivos de fallo: ya hay una entrada para ese juego, ya existe un juego con ese título, ya no se puede deshacer, y un genérico.
- `sampleData.confirmDescription`: ampliado con los juegos eliminados.

### 2.8 Tokens y estilos

**Sin colores nuevos.** Peligro: `bg-rose-deep` con `text-paper`; aviso: `bg-cocoa` con `text-paper` (ya comprobado). Se añade el par `paper` sobre `rose-deep` a `styles.test.ts` (≥ 4.5:1). El anillo de foco global (`orange-deep`) sirve para todo lo nuevo. Posición del aviso: `fixed` con `inset-x-4 bottom-36` en móvil (por encima del lápiz flotante, que está a `5rem` + `3.5rem`, y de la barra inferior) y `md:bottom-8 md:left-1/2 md:w-[28rem] md:-translate-x-1/2` en pantallas anchas; `z-40`, por encima del lápiz (`z-30`) y de la barra (`z-20`).

## 3. Decisiones técnicas

| Decisión                                                                                                                                | Justificación                                                                                                                                                                                                    | Alternativa descartada                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Deshacer = `restore(id)` y el servicio guarda lo eliminado** (papelera en memoria en el mock)                                         | La vista solo conoce ids; con backend equivale a borrado lógico + restaurar. Sin papelera persistida, "recargar = definitivo" sale gratis (spec RF-9)                                                          | Devolver una copia y pasarla a `restore(copia)`: obliga al servidor a aceptar ids del cliente y filtra detalles de almacenamiento a las vistas        |
| **La instantánea no sube de versión**: `removedGameIds` opcional                                                                        | El diario que el usuario ya tiene guardado sigue legible sin migrar nada (spec, Suposición 4). El ADR-002 manda ignorar un formato desconocido: con un salto de versión se perdería                              | `STORAGE_VERSION = 2` con migración v1 → v2: más código y más riesgo para un solo campo opcional                                                      |
| **Código `duplicate_game`** para restaurar un juego cuyo título ya existe                                                               | Es un caso real distinto de `duplicate_entry`; la vista elige el texto por el código (`undoFailureKey`) sin leer mensajes                                                                                       | Reutilizar `invalid` (no distingue) o permitir dos juegos con el mismo título (rompe la normalización de `createGame`)                                |
| **Un solo `useRemoval` para libro y Colección**                                                                                         | Los dos flujos son iguales (eliminar → recargar → ofrecer deshacer → restaurar → recargar); solo cambian la posición y el foco, que llegan como callbacks                                                        | Dos hooks casi idénticos; lógica dentro de `JournalBook` (ya tiene ~430 líneas)                                                                        |
| **Confirmación con el diálogo abierto hasta recargar** (`busy`)                                                                         | Evita enseñar la entrada borrada durante los ~250 ms de la recarga y evita el doble clic                                                                                                                         | Cerrar el diálogo y recargar detrás: parpadeo de la entrada eliminada                                                                                  |
| **Variante `danger` con `rose-deep`**                                                                                                   | Rojo desaturado de la paleta, contraste ya medido contra `page`; solo falta medirlo contra `paper`. Texto "Eliminar" además del color                                                                           | Un rojo nuevo: otro par que medir sin ganar legibilidad                                                                                               |
| **Menú propio sin librería, en `features/collection/`**                                                                                 | Constitución §6: plataforma antes que librería. Un solo uso, así que no va al Design System. Se evita el atributo `popover` porque `happy-dom` no lo implementa y no se podrían probar el cierre ni el foco       | `popover` nativo; una librería de menús                                                                                                               |
| **El aviso vive en la vista** (`useUndoNotice` en la página)                                                                            | "Desaparece al cambiar de vista o recargar" se cumple al desmontarse; no hay estado global                                                                                                                       | Contexto global en `AppLayout`: más estado y reglas de cuándo caduca                                                                                  |
| **Región `aria-live` siempre montada** en `UndoNotice`                                                                                  | Los lectores solo anuncian cambios de una región ya existente; montarla junto con el texto no siempre se anuncia                                                                                                 | Insertar un `role="status"` nuevo cada vez                                                                                                            |
| **Sin animación** al eliminar o restaurar                                                                                               | La spec la excluye; la 002/003 ya tienen sus capas de animación y no hay nada que reutilizar para "desaparecer"                                                                                                  | Reutilizar `PageTurnOverlay`: pasa páginas que el usuario no pidió                                                                                    |
| **Juego de ejemplo = no es propio**, decidido por el prefijo de `newId('game-custom')` en una función de `lib/`                          | Es lo único que distingue hoy ambos tipos sin cambiar los contratos; está en un solo sitio y con test. Con el proveedor externo se sustituirá                                                                    | Añadir un campo `source` a `Game` ahora (la spec no toca el contrato) o pedírselo al servicio con un método nuevo                                     |

## 4. Dependencias nuevas

**Ninguna.** `lucide-react` (`Trash2`, `Ellipsis`, `X`), el elemento `<dialog>` (ya usado), `setTimeout` y los hooks de React. Node 22.14 y `happy-dom` 21: no hace falta ninguna API que no tengan.

## 5. Impacto en documentos base

- **`data-model.md`:** la entrada no sobrevive a su juego (cascada) y el juego sobrevive a su entrada; el modelo no cambia. Mencionar que la instantánea del mock gana `removedGameIds`.
- **`architecture.md` §3.8:** el mock también elimina y deshace (papelera en memoria), con los cuatro métodos nuevos.
- **ADR-002:** añadir una sección "Actualización (feature 005)": la instantánea guarda también los juegos de ejemplo eliminados en un campo opcional, sin subir de versión, y la papelera no se guarda. **Es un cambio en un ADR aprobado y se somete a aprobación** (no se edita en silencio).
- **Spec 003 (sección 9) y spec 004 (RF-1, criterio 1):** anotar "Cambio posterior (005)": eliminar y deshacer eliminar quedan cubiertos aquí; la 004 pasa a "una sola acción **principal** por tarjeta, más el menú ‹⋯›". No se tocan sus `plan.md` ni `tasks.md`.
- **`prd.md`:** sin cambios necesarios (la fila de la Colección sigue siendo válida). La mención de que "eliminar un juego" pasará a "quitar de mi colección" con el proveedor ya está en la spec.
- **`CLAUDE.md`:** al cerrar la feature, añadir la 005 a la lista de implementadas y describir los cuatro métodos, la papelera y `removedGameIds`, `useRemoval` / `useUndoNotice`, `UndoNotice`, `GameMenu` y la regla matizada de la tarjeta. Se propone al usuario.

## 6. Estrategia de verificación

### Automática

| Criterio de la spec                              | Cómo se verifica                                                                                                                                                                                                                  |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Papelera solo en lectura                       | Test de `JournalBook`: aparece junto al lápiz con entrada; no en la página nueva ni en edición                                                                                                                                    |
| 2 Confirmación                                   | Test: título del juego, texto, foco en "Cancelar", Esc/"Cancelar" no eliminan y el foco vuelve a la papelera                                                                                                                      |
| 3 Resultado en el libro                          | Test con `useFastServices`: eliminar una entrada intermedia, la primera y la última; entrada mostrada, indicador "Entrada N de M", foco en el `h2`, aviso "Entrada eliminada: …"; test de `positionAfterRemoval`                |
| 4 Libro vacío                                    | Test: eliminar la única entrada deja `BlankSpread` y el lápiz "Nueva entrada"                                                                                                                                                       |
| 5 El juego sigue                                 | Test con `renderApp`: tras eliminar, `/collection` muestra el juego con "Escribir entrada"                                                                                                                                        |
| 6 Menú de la tarjeta                             | Tests de `GameMenu` (abrir con Intro/Espacio/flecha, flechas, Esc con foco devuelto, Tab y clic fuera, `aria-expanded`, nombre accesible) y de la Colección (un "⋯" por tarjeta, un solo enlace)                              |
| 7 Confirmación del juego                         | Test de la Colección: textos sin entrada, con entrada y de ejemplo                                                                                                                                                                  |
| 8 Resultado en la Colección                      | Test: tarjeta fuera, contador, géneros, URL conservada, aviso y foco en la siguiente / anterior / búsqueda; tests de `neighbourId`                                                                                                  |
| 9 Cascada                                        | Tests del servicio (`deleteGame` con entrada) y de las vistas (libro, Inicio, Perfil sin la entrada)                                                                                                                                |
| 10 Ejemplo y propios                             | Tests del servicio y de la vista con un juego de ejemplo y uno creado con `createGame`                                                                                                                                              |
| 11–12 Deshacer entrada y juego                   | Tests de servicio (`restoreEntry`/`restoreGame` devuelven lo mismo: `id`, `loggedAt`, orden; el de ejemplo vuelve a serlo) y de las vistas (el libro va a la entrada con "Entrada restaurada"; la tarjeta vuelve)                |
| 13 Aviso                                         | Tests de `UndoNotice`, `useDismissTimer` y `useUndoNotice` con `vi.useFakeTimers()`: 10 s, pausa con foco/puntero y cuenta completa al retirarlos, un solo aviso, cierre al desmontar, región `aria-live` siempre presente      |
| 14 Deshacer imposible                            | Tests de servicio (`duplicate_entry`, `duplicate_game`, `not_found`) y de la vista (mensaje no bloqueante, nada duplicado)                                                                                                         |
| 15 Recarga                                       | Test de servicio sobre el mismo `FakeStorage`: crear un servicio nuevo tras eliminar mantiene lo eliminado; la papelera no persiste (`restore` → `not_found`)                                                                       |
| 16 Restaurar datos de ejemplo                    | Test de `resetSampleData` y de `ProfilePage`: vuelven los juegos y entradas de ejemplo eliminados; el texto menciona los juegos                                                                                                    |
| 17 Reflejo                                       | Test con `renderApp`: eliminar y deshacer cambian Inicio, Perfil y Colección sin recargar                                                                                                                                           |
| 18 Buscador de la página nueva                   | Test: el juego eliminado no se sugiere; un título de ejemplo eliminado se añade como juego propio nuevo                                                                                                                             |
| 19 Servicios                                     | `services.write.test.ts` ampliado: `not_found`, cascada, `deleteEntry` no toca el juego, deshacer                                                                                                                                  |
| 20 Fallos y doble clic                           | Test con `vi.spyOn(services.journal, 'deleteEntry')` que rechaza: nada desaparece, error no bloqueante, reintento; doble clic en confirmar y en "Deshacer" llama una sola vez                                                         |
| 21 Destino obsoleto                              | Test de `JournalBook` / `readJournalTarget` con un juego eliminado: libro con la portada cerrada, sin error                                                                                                                         |
| 22 Almacenamiento                                | Tests con `FakeStorage({ failWrites })` y con JSON corrupto: eliminar y deshacer en memoria; instantánea v1 sin `removedGameIds` se sigue leyendo; `removedGameIds` mal formado se ignora                                         |
| 23 Teclado y diálogos                            | Tests de `ConfirmDialog` (`destructive`, `busy`) y de los flujos con `userEvent`. **Las flechas entre elementos del menú y el atrapado de foco real del `<dialog>` los hace el navegador y `happy-dom` no los reproduce**: manual |
| 24 Arquitectura y textos                         | `grep` de que ningún componente importa `services/mock` ni `localStorage`; `git diff --stat packages/contracts` vacío; los textos están en `es.ts`                                                                                  |
| 25 `typecheck`, `lint`, `test`, `build`, `prettier` | Comandos                                                                                                                                                                                                                         |
| Contraste                                        | Ampliar `styles.test.ts` con `paper` sobre `rose-deep`                                                                                                                                                                              |

Tests existentes a ajustar: `CollectionPage.test.tsx` y `CollectionPage.filters.test.tsx` (si cuentan botones por tarjeta: ahora hay un "⋯"; los **enlaces** siguen siendo uno), `ConfirmDialog.test.tsx`, `ProfilePage.test.tsx` (texto de confirmación), `services.write.test.ts` y `store.test.ts` (nuevo formato opcional), y los que enumeran los métodos de `Services` si los hay.

### Manual (la hace el usuario)

- Aspecto de la papelera junto al lápiz, del botón "⋯", del menú, de los diálogos y del aviso, a 360 / 768 / 1280 px, sin scroll horizontal y sin que el aviso tape la barra inferior ni el lápiz flotante.
- Eliminar una entrada y un juego, esperar los 10 segundos, deshacer a mitad de plazo, y comprobar que pasar el ratón o el foco por el aviso lo mantiene.
- Teclado: abrir el menú y recorrerlo con flechas; Esc; Tab fuera del menú; foco atrapado y devuelto en los diálogos; llegar al botón "Deshacer" tras eliminar.
- Lector de pantalla, si es posible: anuncio de "eliminado"/"restaurado" y del aviso.
- Recargar con y sin eliminaciones; abrir dos pestañas; "Restaurar datos de ejemplo".
- Zoom de texto al 200 %.

## 7. Riesgos

| Riesgo                                                                                              | Mitigación                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Perder el diario guardado por cambiar el formato                                                    | No se sube la versión; el campo es opcional; test con una instantánea v1 real (sin `removedGameIds`) que debe leerse íntegra                                                                  |
| El foco acaba en la papelera en vez del encabezado (el diálogo devuelve el foco al origen)          | Cerrar el diálogo y subir `headingFocus` en el mismo lote de estado; los efectos de limpieza corren antes que los nuevos. Test de foco; si falla, forzar el foco en el efecto de `headingFocus` |
| Se enseña un instante la entrada borrada                                                            | El diálogo queda abierto y ocupado hasta tener los datos recargados, y solo entonces se cambia la posición                                                                                       |
| El menú queda tapado por la tarjeta vecina (contextos de apilamiento de las tarjetas inclinadas)    | Subir el `z-index` del `li` con el menú abierto; comprobación manual a 360 y 1280 px                                                                                                           |
| El aviso no se anuncia o desaparece antes de que se lea                                             | Región `aria-live` siempre montada; 10 s con pausa por foco o puntero; botón de cerrar; prueba manual con lector de pantalla                                                                   |
| El aviso tapa el lápiz flotante o la barra inferior en 360 px                                       | Posición calculada para quedar por encima de ambos; comprobación manual                                                                                                                         |
| Deshacer lleva el libro a una entrada mientras el usuario escribe                                   | Pasa por `editing.guard` (confirmación de la 003); si el usuario se queda, el deshacer no se ejecuta                                                                                             |
| Dos pestañas: se elimina algo que ya no existe                                                      | `not_found` en el servicio; la vista recarga y muestra un mensaje no bloqueante                                                                                                                |
| Reconocer un juego "de ejemplo" por un prefijo de id es frágil                                      | Una sola función con test; se sustituye con el proveedor externo. Si el prefijo cambiara, el único efecto es omitir la frase "puedes recuperarlo con Restaurar datos de ejemplo"               |
| `JournalBook` ya es grande                                                                          | La lógica nueva va en `useRemoval`, `positionAfterRemoval` y `RemoveEntryButton`; en el componente solo queda el cableado                                                                       |
| `happy-dom` no reproduce flechas de teclado ni el atrapado de foco real                             | Se prueba lo que sí reproduce y se anota la comprobación manual                                                                                                                                  |
