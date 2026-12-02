import { loadEnv } from '../config/env';
import { describeStartupError } from '../config/startupError';
import { DEMO_EMAIL, runSeed } from './sampleData';

// npm run seed -w @game-journal/api: leaves the demo account of the development database empty.
try {
  await runSeed(loadEnv());
  console.log(`The demo account ${DEMO_EMAIL} is ready and empty: search for games in the app.`);
  console.log('Its password is in the README. Sessions opened with it before were closed.');
} catch (error) {
  console.error(describeStartupError(error));
  process.exitCode = 1;
}
