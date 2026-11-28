import { userSchema } from '@game-journal/contracts';
import { api, errorCode, expectNoInternalFields } from '../test/api';
import { withTestDatabase } from '../test/db';

withTestDatabase();

describe('GET /api/v1/users/me', () => {
  it('answers the default user, created on the first request (CA-20)', async () => {
    const response = await api().get('/api/v1/users/me');
    expect(response.status).toBe(200);
    expect(userSchema.parse(response.body).displayName).toBe('Alex');
    expectNoInternalFields(response);
    expect((await api().get('/api/v1/users/me')).body.id).toBe(response.body.id);
  });
});

describe('PATCH /api/v1/users/me/preferences', () => {
  it('saves the language and keeps it', async () => {
    const response = await api().patch('/api/v1/users/me/preferences').send({ locale: 'en' });
    expect(response.status).toBe(200);
    expect(response.body.preferences).toEqual({ locale: 'en' });
    expect((await api().get('/api/v1/users/me')).body.preferences).toEqual({ locale: 'en' });
  });

  it('answers {} with 200 and no change', async () => {
    await api().patch('/api/v1/users/me/preferences').send({ locale: 'es' });
    const response = await api().patch('/api/v1/users/me/preferences').send({});
    expect(response.status).toBe(200);
    expect(response.body.preferences).toEqual({ locale: 'es' });
  });

  it('rejects an unknown language with 400 and the field', async () => {
    const response = await api().patch('/api/v1/users/me/preferences').send({ locale: 'fr' });
    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('invalid');
    expect(response.body.error.details[0].field).toBe('locale');
  });

  it('ignores unknown fields', async () => {
    const response = await api()
      .patch('/api/v1/users/me/preferences')
      .send({ locale: 'en', theme: 'dark', displayName: 'Hacker' });
    expect(response.status).toBe(200);
    expect(response.body.preferences).toEqual({ locale: 'en' });
    expect(response.body.displayName).toBe('Alex');
  });
});
