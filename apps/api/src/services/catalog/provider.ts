import type { CatalogGame, CatalogSearchHit } from '@game-journal/contracts';

/** A search result as the catalogue knows it: whether the player has it is added later. */
export type CatalogHitData = Omit<CatalogSearchHit, 'collectionGameId'>;

/** A catalogue game's page as the catalogue knows it. */
export type CatalogGameData = Omit<CatalogGame, 'collectionGameId'>;

/** The game catalogue, whoever provides it (ADR-005). Tests use a fake one. */
export interface GameCatalogProvider {
  /** Games that can be added whose name matches, best first. `text` is already clean. */
  search(text: string): Promise<CatalogHitData[]>;
  /** The game's page; `undefined` when there is no game that can be added with that id. */
  getGame(igdbId: number): Promise<CatalogGameData | undefined>;
}

/**
 * The catalogue could not answer: unreachable, failing or asking to slow down. Its message is for
 * the developer and never carries a credential.
 */
export class ProviderUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderUnavailableError';
  }
}
