import { port, suite } from '../../tools/build/playwright.base';

const url = `http://localhost:${port(4200)}`;

export default suite('parity', {
  use: { baseURL: url },
  webServer: {
    command: `node ../../tools/build/serve.mjs ../../dist/examples/browser ${port(4200)}`,
    url,
    reuseExistingServer: false,
  },
});
