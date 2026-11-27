import type { es } from './es';

/** The same keys as `es` with any text: what every language has to provide. */
type Texts<T> = { [K in keyof T]: T[K] extends string ? string : Texts<T[K]> };

export type Translations = Texts<typeof es>;
