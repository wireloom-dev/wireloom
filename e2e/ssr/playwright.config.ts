import { port, suite } from '../../tools/build/playwright.base';

const url = `http://localhost:${port(4201)}`;

export default suite('ssr', {
  use: { baseURL: url },
  webServer: {
    command: 'node ../../dist/ssr-fixture/server/server.mjs',
    env: { PORT: String(port(4201)) },
    url,
    reuseExistingServer: false,
  },
});
