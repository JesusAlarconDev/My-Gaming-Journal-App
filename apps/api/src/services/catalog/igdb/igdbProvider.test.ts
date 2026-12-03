import { createIgdbProvider } from './igdbProvider';

const HADES = { id: 1, name: 'Hades', platforms: [{ id: 6, name: 'PC' }] };

/** Answers Twitch's token and, for IGDB, the rows given for each endpoint. */
function fakeIgdb(rows: Record<string, unknown[]>) {
  return vi.fn<typeof fetch>((url) => {
    const address = String(url);
    if (address.startsWith('https://id.twitch.tv/')) {
      return Promise.resolve(Response.json({ access_token: 't', expires_in: 3600 }));
    }
    return Promise.resolve(Response.json(rows[address.split('/v4/')[1]!] ?? []));
  });
}

const provider = (send: typeof fetch) =>
  createIgdbProvider({ clientId: 'client', clientSecret: 'secret', fetch: send });

describe('createIgdbProvider', () => {
  it('searches and turns the rows into hits', async () => {
    const send = fakeIgdb({ games: [HADES] });
    expect(await provider(send).search('hades')).toEqual([
      { igdbId: 1, title: 'Hades', platforms: ['PC'] },
    ]);
  });

  it('joins a game with its time to beat, with one token for both requests', async () => {
    const send = fakeIgdb({
      games: [HADES],
      game_time_to_beats: [{ normally: 80000 }],
    });
    const game = await provider(send).getGame(1);
    expect(game?.title).toBe('Hades');
    expect(game?.details.timeToBeat).toEqual({ normally: 80000 });
    const addresses = send.mock.calls.map(([url]) => String(url));
    expect(addresses.filter((url) => url.includes('twitch'))).toHaveLength(1);
    expect(addresses).toContain('https://api.igdb.com/v4/game_time_to_beats');
  });

  it('returns undefined for a game that does not exist or cannot be added', async () => {
    expect(await provider(fakeIgdb({})).getGame(999)).toBeUndefined();
  });

  it('has no page for a toy', async () => {
    const toy = { id: 2, name: 'LCD', platforms: [{ id: 411, name: 'LCD' }] };
    expect(await provider(fakeIgdb({ games: [toy] })).getGame(2)).toBeUndefined();
  });
});
