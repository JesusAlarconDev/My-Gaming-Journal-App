/*
 * Development only: asks the real IGDB to check the assumptions of the adapter (012, C9).
 * Run from apps/api:
 *   npx tsx --env-file=.env src/scripts/igdbProbe.ts <endpoint> "<apicalypse>" [...]
 *   npx tsx --env-file=.env src/scripts/igdbProbe.ts search "<text>" [...]   (what the app gets)
 * It prints the rows of the answer, never the credentials or the token.
 */
import { createIgdbClient } from '../services/catalog/igdb/igdbClient';
import { createIgdbProvider } from '../services/catalog/igdb/igdbProvider';
import { createRequestQueue } from '../services/catalog/igdb/requestQueue';
import { createTwitchToken } from '../services/catalog/igdb/twitchToken';

const { IGDB_CLIENT_ID: clientId, IGDB_CLIENT_SECRET: clientSecret } = process.env;
const pairs = process.argv.slice(2);

if (!clientId || !clientSecret || pairs.length < 2) {
  console.error('Needs IGDB_CLIENT_ID, IGDB_CLIENT_SECRET and pairs of <endpoint> "<query>".');
  process.exit(1);
}

const client = createIgdbClient({
  clientId,
  token: createTwitchToken({ clientId, clientSecret }),
  queue: createRequestQueue(),
});
const provider = createIgdbProvider({ clientId, clientSecret });

for (let index = 0; index + 1 < pairs.length; index += 2) {
  const [endpoint, query] = [pairs[index]!, pairs[index + 1]!];
  console.log(`## ${endpoint} · ${query}`);
  if (endpoint === 'search') {
    const hits = await provider.search(query);
    // The order of the Collection: newest first.
    hits.sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
    console.log(`${hits.length} results`);
    for (const { releaseDate, title, platforms } of hits) {
      console.log(`${releaseDate} | ${title} | ${platforms.slice(0, 4).join(', ')}`);
    }
  } else {
    for (const row of await client.post(endpoint, query)) console.log(JSON.stringify(row));
  }
}
