import { ApiError } from '../../errors/ApiError';
import { ProviderUnavailableError } from './provider';

/**
 * Asks the catalogue for something the player is waiting for: when it cannot answer, the request
 * answers `provider_unavailable`, and the reason is only logged here.
 */
export async function fromCatalog<T>(ask: () => Promise<T>): Promise<T> {
  try {
    return await ask();
  } catch (error) {
    if (!(error instanceof ProviderUnavailableError)) throw error;
    if (process.env.NODE_ENV !== 'test') console.error(error.message);
    throw new ApiError('provider_unavailable', 'The game catalogue is not answering');
  }
}
