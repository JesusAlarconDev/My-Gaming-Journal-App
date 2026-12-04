import express from 'express';
import request from 'supertest';
import { ApiError } from '../errors/ApiError';
import { errorHandler } from './errorHandler';

function appThatThrows(error: unknown) {
  const app = express();
  app.use(express.json({ limit: '1kb' }));
  app.post('/echo', (req, res) => {
    res.json(req.body);
  });
  app.get('/boom', () => {
    throw error;
  });
  app.use(errorHandler);
  return app;
}

describe('errorHandler', () => {
  it('answers an ApiError with its status, code, message and details', async () => {
    const details = [{ field: 'rating', message: 'Too big' }];
    const response = await request(appThatThrows(new ApiError('invalid', 'Bad', details))).get(
      '/boom',
    );
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { code: 'invalid', message: 'Bad', details } });
  });

  it.each([
    ['not_found', 404],
    ['duplicate_entry', 409],
    ['duplicate_game', 409],
    ['duplicate_bookmark', 409],
    ['bookmark_limit', 409],
    ['unauthorized', 401],
    ['invalid_credentials', 401],
    ['email_taken', 409],
    ['rate_limited', 429],
    ['image_too_large', 413],
    ['unsupported_image', 415],
    ['storage_unavailable', 503],
  ] as const)('answers %s with %i and no details', async (code, status) => {
    const response = await request(appThatThrows(new ApiError(code, 'Nope'))).get('/boom');
    expect(response.status).toBe(status);
    expect(response.body).toEqual({ error: { code, message: 'Nope' } });
  });

  it('answers malformed JSON with 400 invalid', async () => {
    const response = await request(appThatThrows(null))
      .post('/echo')
      .set('Content-Type', 'application/json')
      .send('{"title": ');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid');
  });

  it('answers a body over the limit with 413 invalid', async () => {
    const response = await request(appThatThrows(null))
      .post('/echo')
      .send({ review: 'a'.repeat(2000) });
    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('invalid');
  });

  it('answers a CastError with 404 not_found', async () => {
    const castError = Object.assign(new Error('Cast to ObjectId failed'), { name: 'CastError' });
    const response = await request(appThatThrows(castError)).get('/boom');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });

  it('answers anything else with 500 internal and no internal details', async () => {
    const response = await request(
      appThatThrows(new Error('connection to db-secret-host refused')),
    ).get('/boom');
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: { code: 'internal', message: 'Something went wrong' } });
    expect(response.text).not.toContain('db-secret-host');
    expect(response.text).not.toContain('stack');
  });

  it('logs only the unexpected error, never the request, its token or its cookie (CA 24)', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const response = await request(appThatThrows(new Error('Something broke')))
        .get('/boom')
        .set('Authorization', 'Bearer secret-access-token')
        .set('Cookie', 'gj_refresh=secret-refresh-token');
      expect(response.status).toBe(500);
      expect(log).toHaveBeenCalledTimes(1);
      const logged = log.mock.calls
        .flat()
        .map((value) =>
          value instanceof Error ? `${value.message}\n${value.stack}` : String(value),
        )
        .join('\n');
      expect(logged).toContain('Something broke');
      expect(logged).not.toContain('secret-access-token');
      expect(logged).not.toContain('secret-refresh-token');
    } finally {
      log.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});
