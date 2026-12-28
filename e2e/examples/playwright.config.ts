import { port, suite } from '../../tools/build/playwright.base';

const url = `http://localhost:${port(4209)}`;

// The pages of the example groups in a browser: one spec per group, support.ts for what they share.
export default suite('examples', {
  fullyParallel: true,
  // Has the machine for itself: webgl.config.ts.
  testIgnore: 'renderer-webgl.spec.ts',
  use: { baseURL: url },
  webServer: {
    command: `node ../../tools/build/serve.mjs ../../dist/examples/browser ${port(4209)}`,
    url,
    reuseExistingServer: false,
  },
});
