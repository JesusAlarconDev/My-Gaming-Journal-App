import express from 'express';
import request from 'supertest';
import { errorHandler } from './errorHandler';
import { sameOrigin } from './sameOrigin';

const app = express();
app.post('/action', sameOrigin, (_req, res) => {
  res.status(204).end();
});
app.use(errorHandler);

const post = (headers: Record<string, string>) => {
  const call = request(app).post('/action');
  for (const [name, value] of Object.entries(headers)) call.set(name, value);
  return call;
};
const json = { 'Content-Type': 'application/json' };

describe('sameOrigin', () => {
  it('lets JSON from the same origin, typed in the address bar, or from a non-browser through', async () => {
    expect((await post({ ...json, 'Sec-Fetch-Site': 'same-origin' })).status).toBe(204);
    expect((await post({ ...json, 'Sec-Fetch-Site': 'none' })).status).toBe(204);
    expect((await post(json)).status).toBe(204);
    expect((await post({ 'Content-Type': 'application/json; charset=utf-8' })).status).toBe(204);
  });

  it('refuses requests another site sends', async () => {
    for (const site of ['cross-site', 'same-site']) {
      const response = await post({ ...json, 'Sec-Fetch-Site': site });
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('unauthorized');
    }
  });

  it('refuses anything that is not JSON, as a form would send', async () => {
    for (const type of ['application/x-www-form-urlencoded', 'text/plain', 'multipart/form-data']) {
      expect((await post({ 'Content-Type': type })).status).toBe(403);
    }
    expect((await post({})).status).toBe(403);
  });
});
