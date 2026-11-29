import { loadEnv } from '../config/env';
import { describeStartupError } from '../config/startupError';
import { DEMO_EMAIL, runSeed } from './sampleData';

// npm run seed -w @game-journal/api: loads the sample data into the development database.
try {
  const { games, entries } = await runSeed(loadEnv());
  console.log(`Sample data loaded: ${games} games and ${entries} entries, for ${DEMO_EMAIL}.`);
  console.log('Its password is in the README. Sessions opened with it before were closed.');
} catch (error) {
  console.error(describeStartupError(error));
  process.exitCode = 1;
}
