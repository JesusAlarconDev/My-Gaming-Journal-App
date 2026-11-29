import { createHttpServices } from './http';

export { ServiceError, isServiceError } from './errors';
export type { ServiceErrorCode } from './errors';
export type { AuthService, GameService, JournalService, Services, UserService } from './types';

/**
 * The services the app uses: the API, at `/api/v1` (the dev server sends it on to the API). Tests
 * never get here: `test/setup.ts` puts the mock in its place.
 */
export const services = createHttpServices();
