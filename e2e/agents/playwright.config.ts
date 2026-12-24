// An agent of the browser against real WebMCP: the example pages of the group `agents`, and the pages in fixture/,
// which the suite builds itself and renders on a server.
import { port, suite } from '../../tools/build/playwright.base';

export const examples = `http://localhost:${port(4211)}`;
export const fixture = `http://localhost:${port(4212)}`;

export default suite('agents', {
  fullyParallel: true,
  use: {
    baseURL: examples,
    // `WebMCPTesting`, the name of the flag in chrome://flags, does nothing in Chromium 158 here.
    launchOptions: { args: ['--enable-blink-features=WebMCP'] },
  },
  webServer: [
    {
      command: `node ../../tools/build/serve.mjs ../../dist/examples/browser ${port(4211)}`,
      url: examples,
      reuseExistingServer: false,
    },
    {
      command: 'node ../../../node_modules/@angular/cli/bin/ng.js build && node dist/server/server.mjs',
      cwd: './fixture',
      env: { NG_CLI_ANALYTICS: 'false', PORT: port(4212) },
      url: `${fixture}/empty`,
      timeout: 300_000,
      reuseExistingServer: false,
    },
  ],
});
