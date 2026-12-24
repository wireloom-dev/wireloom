import { port, suite } from '../../tools/build/playwright.base';

const url = `http://localhost:${port(4208)}`;

// The pages of the group `declarative` of the examples application, and nothing registered for them.
export default suite('declarative', {
  fullyParallel: true,
  use: { baseURL: url },
  webServer: {
    command: `node ../../tools/build/serve.mjs ../../dist/examples/browser ${port(4208)}`,
    url,
    reuseExistingServer: false,
  },
});
