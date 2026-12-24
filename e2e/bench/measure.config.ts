// The measurement. `node e2e/bench/run.mjs` starts it.
import { benchSuite } from './settings';

export default benchSuite({ testMatch: 'measure.ts', timeout: 0, retries: 0 });
