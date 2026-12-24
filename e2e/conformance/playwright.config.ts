import { port, suite } from '../../tools/build/playwright.base';

const url = `http://localhost:${port(4205)}/`;
const base = suite('conformance', {
  reporter: [['list'], ['./reporter.ts']],
  use: { baseURL: url },
  webServer: {
    command: `node ../../tools/build/serve.mjs ../../dist/reference ${port(4205)}`,
    url: `${url}react-flow/index.html`,
    reuseExistingServer: false,
  },
});

// Chromium only: touch and the pinch of a touchpad come from its protocol, and the kernel is the same everywhere.
export default { ...base, projects: (base.projects ?? []).filter(({ name }) => name === 'chromium') };
