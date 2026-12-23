import { suite } from '../../tools/build/playwright.base';

// Its own CI job, on a Chromium started with WebMCP enabled. WP-017 confirms the flag.
export default suite('agents', {
  use: { launchOptions: { args: ['--enable-features=WebMCPTesting'] } },
});
