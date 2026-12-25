// What a flow of 1,000 nodes costs a server: the budget of WP-311. plan/reports/WP-311.md says how it was chosen.
import { expect, test } from '@playwright/test';
import { gzipSync } from 'node:zlib';

/**
 * The HTML is the same on every machine: 1,607,226 B when this was set, of which 22,382 B are the names of the nodes
 * for assistive technology (WP-313). Within a hundredth of it.
 */
const MAX_BYTES = 1_620_000;
/**
 * Of the fastest of seven renders, because a busy machine makes some of them long and seldom all: 320 ms when this was
 * set, on the machine of the owner. Six times that is for a slow hosted one. What it finds is a render that has
 * become several times slower, as by work for every pair of nodes; for less there is the benchmark.
 */
const MAX_MILLISECONDS = 2_000;

test('1,000 nodes and 999 edges are in the HTML, within the budget of size and time', async ({ request }) => {
  test.slow();
  const times: number[] = [];
  let html = '';
  for (let run = 0; run < 7; run++) {
    const response = await request.get('/large');
    times.push(Number(response.headers()['x-render-time']));
    html = await response.text();
  }
  expect(html.match(/<div wlkitnode=""/g)).toHaveLength(1000);
  expect(html.match(/<g wlEdgeView=""/g)).toHaveLength(999);

  const bytes = Buffer.byteLength(html);
  const fastest = Math.min(...times);
  test.info().annotations.push({
    type: '1k nodes',
    description: `${String(bytes)} B, ${String(gzipSync(html).byteLength)} B gzip, ${times.join(' ')} ms`,
  });
  expect(bytes).toBeLessThanOrEqual(MAX_BYTES);
  expect(fastest).toBeLessThanOrEqual(MAX_MILLISECONDS);
});
