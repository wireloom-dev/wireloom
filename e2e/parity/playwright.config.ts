import { suite } from '../../tools/build/playwright.base';

export default suite('parity', {
  use: { baseURL: 'http://localhost:4200' },
  webServer: {
    command: 'node ../../tools/build/serve.mjs ../../dist/examples/browser 4200',
    url: 'http://localhost:4200',
    reuseExistingServer: false,
  },
});
