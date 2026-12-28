import { port, suite } from '../../tools/build/playwright.base';

const url = `http://localhost:${port(4216)}`;

// The pages with WebGL, one after the other and with nothing beside them. Without a graphics card, as in CI, a browser
// draws them on the processor and needs all of it: a test that ran at the same time took up to thirty times as long.
const config = suite('examples-webgl', {
  testMatch: 'renderer-webgl.spec.ts',
  workers: 1,
  use: { baseURL: url },
  webServer: {
    command: `node ../../tools/build/serve.mjs ../../dist/examples/browser ${port(4216)}`,
    url,
    reuseExistingServer: false,
  },
});

// A third of the pixels to draw. A device of Playwright has a window of its own, which comes before the one of `use`.
export default {
  ...config,
  projects: config.projects?.map((project) => ({
    ...project,
    use: { ...project.use, viewport: { width: 740, height: 420 } },
  })),
};
