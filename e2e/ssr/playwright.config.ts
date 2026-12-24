import { port, suite } from '../../tools/build/playwright.base';

const url = `http://localhost:${port(4201)}`;

/** The same pages from a development build: only that one checks the DOM while it hydrates. */
export const developmentUrl = `http://localhost:${port(4203)}`;

const server = (directory: string, at: string) => ({
  command: `node ../../dist/${directory}/server/server.mjs`,
  env: { PORT: new URL(at).port },
  url: at,
  reuseExistingServer: false,
});

export default suite('ssr', {
  use: { baseURL: url },
  webServer: [server('ssr-fixture', url), server('ssr-fixture-development', developmentUrl)],
});
