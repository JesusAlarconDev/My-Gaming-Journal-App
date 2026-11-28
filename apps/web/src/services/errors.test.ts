import { API_ERROR_CODES, type ApiErrorCode } from '@game-journal/contracts';
import { ServiceError, isServiceError, type ServiceErrorCode } from './errors';

describe('ServiceErrorCode', () => {
  it('has every code the API answers with, and network', () => {
    expectTypeOf<ServiceErrorCode>().toEqualTypeOf<ApiErrorCode | 'network'>();
    const codes: ServiceErrorCode[] = [...API_ERROR_CODES, 'network'];
    for (const code of codes) {
      expect(new ServiceError(code, '').code).toBe(code);
    }
  });

  it('recognises the server and connection failures', () => {
    expect(isServiceError(new ServiceError('internal', 'boom'), 'internal')).toBe(true);
    expect(isServiceError(new ServiceError('network', 'offline'), 'network')).toBe(true);
    expect(isServiceError(new ServiceError('network', 'offline'), 'internal')).toBe(false);
    expect(isServiceError(new Error('boom'))).toBe(false);
  });
});
