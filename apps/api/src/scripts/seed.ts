import { loadEnv } from '../config/env';
import { describeStartupError } from '../config/startupError';
import { runSeed } from './sampleData';

// npm run seed -w @game-journal/api: loads the sample data into the development database.
try {
  const { games, entries } = await runSeed(loadEnv());
  console.log(`Sample data loaded: ${games} games and ${entries} entries.`);
} catch (error) {
  console.error(describeStartupError(error));
  process.exitCode = 1;
}
