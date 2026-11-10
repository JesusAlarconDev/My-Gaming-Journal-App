import { createMockServices } from './mock';

export { ServiceError, isServiceError } from './errors';
export type { ServiceErrorCode } from './errors';
export type { GameService, JournalService, SandboxService, Services, UserService } from './types';

/** Active service implementation. Swap for HTTP services in the backend phase. */
export const services = createMockServices({ delayMs: 250 });
