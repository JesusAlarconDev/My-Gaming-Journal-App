import { ApiError } from '../../errors/ApiError';
import { StorageUnavailableError } from './storage';

/**
 * Asks the storage for something the player is waiting for: when it cannot, the request answers
 * `storage_unavailable`, and the reason is only logged here.
 */
export async function fromStorage<T>(ask: () => Promise<T>): Promise<T> {
  try {
    return await ask();
  } catch (error) {
    if (!(error instanceof StorageUnavailableError)) throw error;
    if (process.env.NODE_ENV !== 'test') console.error(error.message);
    throw new ApiError('storage_unavailable', 'Pictures cannot be saved right now');
  }
}
