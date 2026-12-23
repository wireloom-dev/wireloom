import { suite } from '../../tools/build/playwright.base';

export default suite('ssr', {
  use: { baseURL: 'http://localhost:4201' },
  webServer: {
    command: 'node ../../dist/ssr-fixture/server/server.mjs',
    env: { PORT: '4201' },
    url: 'http://localhost:4201',
    reuseExistingServer: false,
  },
});
