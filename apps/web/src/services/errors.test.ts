import { API_ERROR_CODES, type ApiErrorCode } from '@game-journal/contracts';
import { ServiceError, type ServiceErrorCode } from './errors';

describe('ServiceErrorCode', () => {
  it('only uses codes the API answers with', () => {
    expectTypeOf<ServiceErrorCode>().toExtend<ApiErrorCode>();
    const codes: ServiceErrorCode[] = [
      'duplicate_entry',
      'duplicate_game',
      'duplicate_bookmark',
      'bookmark_limit',
      'not_found',
      'invalid',
    ];
    for (const code of codes) {
      expect(API_ERROR_CODES).toContain(new ServiceError(code, '').code);
    }
  });
});
