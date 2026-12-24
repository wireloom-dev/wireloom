// What a flow of 1,000 nodes costs a server. WP-311 records the budget.
import { expect, test } from '@playwright/test';
import { gzipSync } from 'node:zlib';

test('1,000 nodes and 999 edges are in the HTML, within its size', async ({ request }) => {
  test.slow();
  const times: number[] = [];
  let html = '';
  for (let run = 0; run < 5; run++) {
    const response = await request.get('/large');
    times.push(Number(response.headers()['x-render-time']));
    html = await response.text();
  }
  expect(html.match(/<div wlkitnode=""/g)).toHaveLength(1000);
  expect(html.match(/<g wlEdgeView=""/g)).toHaveLength(999);

  const bytes = Buffer.byteLength(html);
  const zipped = gzipSync(html).byteLength;
  const [first = NaN] = times;
  // The first ones wait for the compiler of the engine.
  const median = times.slice(2).sort((a, b) => a - b)[1] ?? NaN;
  test.info().annotations.push({
    type: '1k nodes',
    description: `${String(bytes)} B, ${String(zipped)} B gzip, first ${String(first)} ms, then ${String(median)} ms`,
  });
  // The size does not depend on the machine, so it has a limit: 5 % above what it was when the suite was written.
  expect(bytes).toBeLessThan(1_700_000);
});
