import { suite } from '../../tools/build/playwright.base';

const port = process.env['SPIKE_PORT'] ?? '4311';

export default suite('spike-011', {
  testMatch: '*.e2e.ts',
  timeout: 90_000,
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: 'node dist/server/server.mjs',
    env: { PORT: port },
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
