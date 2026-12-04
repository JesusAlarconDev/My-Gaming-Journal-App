import request from 'supertest';
import { createApp } from './app';
import { TEST_JWT_SECRET, testCaptures, testCatalog } from './test/api';

const app = createApp({
  jwtSecret: TEST_JWT_SECRET,
  catalog: testCatalog,
  captures: testCaptures,
});

describe('createApp', () => {
  it('answers the health check', async () => {
    const response = await request(app).get('/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('answers an unknown route with 404 not_found', async () => {
    const response = await request(app).get('/api/v1/nothing-here');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
    expect((await request(app).get('/')).status).toBe(404);
  });

  it('sends security headers and hides the framework', async () => {
    const response = await request(app).get('/api/v1/health');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('allows no other origin: browsers only reach it from its own (the web, through its proxy)', async () => {
    const other = await request(app).get('/api/v1/health').set('Origin', 'https://evil.example');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
    const preflight = await request(app)
      .options('/api/v1/entries')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(preflight.headers['access-control-allow-origin']).toBeUndefined();
  });
});
