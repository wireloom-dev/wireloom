// The site in a browser, served by its own server. Build both first:
//   pnpm exec ng build docs
//   pnpm exec ng build docs --configuration development --output-path dist/docs-development
//   pnpm exec playwright test -c apps/docs/src/e2e/playwright.config.ts
import { port, suite } from '../../../../tools/build/playwright.base';

const url = `http://localhost:${port(4213)}`;

/** The same pages from a development build: only that one checks the DOM while it hydrates, and says so. */
export const developmentUrl = `http://localhost:${port(4214)}`;

const server = (directory: string, at: string) => ({
  command: `node ../../../../dist/${directory}/server/server.mjs`,
  env: { PORT: new URL(at).port },
  url: at,
  reuseExistingServer: false,
});

export default suite('docs', {
  use: { baseURL: url },
  webServer: [server('docs', url), server('docs-development', developmentUrl)],
});
