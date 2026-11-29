import { userSchema } from '@game-journal/contracts';
import { api, errorCode, expectNoInternalFields, testPlayer, withTestPlayer } from '../test/api';
import { withTestDatabase } from '../test/db';

withTestDatabase();
withTestPlayer();

describe('GET /api/v1/users/me', () => {
  it('answers the signed-in player, with their email', async () => {
    const response = await api().get('/api/v1/users/me');
    expect(response.status).toBe(200);
    const user = userSchema.parse(response.body);
    expect(user.id).toBe((await testPlayer()).toString());
    expect(user.displayName).toBe('Alex');
    expect(user.email).toMatch(/@example\.com$/);
    expectNoInternalFields(response);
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
