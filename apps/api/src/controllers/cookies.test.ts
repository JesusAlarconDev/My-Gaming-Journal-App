import express from 'express';
import request from 'supertest';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './cookies';

const app = express();
app.get('/read', (req, res) => {
  res.json({ token: readRefreshCookie(req) ?? null });
});
app.get('/set', (_req, res) => {
  setRefreshCookie(res, 'abc_DEF-123');
  res.end();
});
app.get('/clear', (_req, res) => {
  clearRefreshCookie(res);
  res.end();
});

const read = (cookie?: string) => {
  const call = request(app).get('/read');
  return (cookie === undefined ? call : call.set('Cookie', cookie)).then(
    (response) => response.body.token,
  );
};

describe('the refresh cookie', () => {
  it('is HttpOnly, Secure, SameSite=Strict, only for /api/v1/auth, for seven days (CA 5)', async () => {
    const cookie = (await request(app).get('/set')).headers['set-cookie']?.[0] ?? '';
    expect(cookie).toMatch(/^gj_refresh=abc_DEF-123;/);
    expect(cookie).toContain('Max-Age=604800');
    expect(cookie).toContain('Path=/api/v1/auth');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Strict');
  });

  it('is cleared with the same path', async () => {
    const cookie = (await request(app).get('/clear')).headers['set-cookie']?.[0] ?? '';
    expect(cookie).toMatch(/^gj_refresh=;/);
    expect(cookie).toContain('Path=/api/v1/auth');
    expect(cookie).toContain('Expires=Thu, 01 Jan 1970');
  });

  it('is read among other cookies', async () => {
    expect(await read('theme=dark; gj_refresh=abc_DEF-123; other=1')).toBe('abc_DEF-123');
    expect(await read('gj_refresh=abc')).toBe('abc');
  });

  it('is missing without the header, without the cookie, or with a value that is not a token', async () => {
    expect(await read()).toBeNull();
    expect(await read('theme=dark')).toBeNull();
    expect(await read('xgj_refresh=abc')).toBeNull();
    expect(await read('gj_refresh=a%20b')).toBeNull();
    expect(await read('gj_refresh=')).toBeNull();
  });
});
