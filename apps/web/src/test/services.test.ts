import { ServiceError, isServiceError, services } from '@/services';
import { testServices } from './services';

describe('the services of the tests', () => {
  it('are the mock, never the network', () => {
    expect(services).toBe(testServices);
  });

  it('raise the real ServiceError', async () => {
    const error: unknown = await services.journal.deleteEntry('missing').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ServiceError);
    expect(isServiceError(error, 'not_found')).toBe(true);
  });

  it('start every test from the sample data', async () => {
    const before = (await services.games.listGames()).length;
    await services.games.createGame('A game only this test writes');
    expect(await services.games.listGames()).toHaveLength(before + 1);
  });

  it('do not keep what the test before wrote', async () => {
    const titles = (await services.games.listGames()).map((game) => game.title);
    expect(titles).not.toContain('A game only this test writes');
  });
});
