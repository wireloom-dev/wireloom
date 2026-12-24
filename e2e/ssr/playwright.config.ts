import { port, suite } from '../../tools/build/playwright.base';

const url = `http://localhost:${port(4201)}`;

/** The same pages from a development build: only that one checks the DOM while it hydrates. */
export const developmentUrl = `http://localhost:${port(4203)}`;

const server = (directory: string, at: string) => ({
  // With source maps the server can say in which file of the sources a finding is.
  command: `node --enable-source-maps ../../dist/${directory}/server/server.mjs`,
  env: { PORT: new URL(at).port },
  url: at,
  reuseExistingServer: false,
});

export default suite('ssr', {
  // All of them ask the same two servers, and a server renders one page at a time.
  workers: 4,
  use: { baseURL: url },
  webServer: [server('ssr-fixture', url), server('ssr-fixture-development', developmentUrl)],
});
