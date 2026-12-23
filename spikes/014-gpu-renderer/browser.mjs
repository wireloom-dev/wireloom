// Shared by check.mjs and measure.mjs: a free port, and Chromium on the real GPU.
import { createServer } from 'node:net';
import { chromium } from 'playwright';

export const freePort = () =>
  new Promise((resolve) => {
    const probe = createServer().listen(0, () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

export const launch = (args = []) =>
  chromium.launch({
    channel: 'chromium', // the new headless mode, which can use the GPU
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...args],
  });
