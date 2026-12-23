// Every trace through upstream XYPanZoom and through the prototype, on a fake clock. Prints the deviation table.
import { expect, test, type Page } from '@playwright/test';
import { traces } from '../page/traces';
import type { Viewport } from '../math/viewport';

interface Replay {
  setup(side: string, trace: number): void;
  apply(step: number): void;
  read(): Viewport;
  results(): string[];
}
type ReplayWindow = Window & { replay: Replay };

async function run(page: Page, side: string, index: number) {
  await page.goto('/replay');
  await page.evaluate(([s, i]) => (window as unknown as ReplayWindow).replay.setup(s as string, i as number), [side, index]);
  const samples: Viewport[] = [];
  const at: number[] = [];
  let step = -1;
  const read = async () => {
    samples.push(await page.evaluate(() => (window as unknown as ReplayWindow).replay.read()));
    at.push(step);
  };
  const frames = async (ms: number) => {
    for (let t = 0; t < ms; t += 16) {
      await page.clock.runFor(16);
      await read();
    }
  };
  await frames(16);
  for (const [i, next] of traces[index]!.steps.entries()) {
    step = i;
    if ('wait' in next) {
      await frames(next.wait);
    } else {
      await page.evaluate((n) => (window as unknown as ReplayWindow).replay.apply(n), i);
      await read();
    }
  }
  await frames(800);
  const results = await page.evaluate(() => (window as unknown as ReplayWindow).replay.results());
  return { samples, results, at };
}

const table: string[] = [];

// One worker per file and browser, so the table is printed once, complete.
test.describe.configure({ mode: 'default' });
test.setTimeout(180_000);

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(60_000);
});

for (const [index, trace] of traces.entries()) {
  test(trace.name, async ({ page }) => {
    const theirs = await run(page, 'upstream', index);
    const ours = await run(page, 'ours', index);
    expect(ours.samples.length).toBe(theirs.samples.length);
    const max = { x: 0, y: 0, zoom: 0 };
    let worst = '';
    let first = '';
    theirs.samples.forEach((a, i) => {
      const b = ours.samples[i]!;
      for (const key of ['x', 'y', 'zoom'] as const) {
        const d = Math.abs(a[key] - b[key]);
        if (!first && d > (key === 'zoom' ? 1e-6 : 0.5)) {
          const n = theirs.at[i]!;
          const around = trace.steps.slice(Math.max(0, n - 7), n + 1).map((step) => JSON.stringify(step));
          first = `first at step ${n}, ${key}: upstream ${JSON.stringify(a)}, ours ${JSON.stringify(b)}\n${around.join('\n')}`;
        }
        if (d > max[key]) {
          max[key] = d;
          worst = `sample ${i} ${key}: upstream ${a[key]}, ours ${b[key]}`;
        }
      }
    });
    const distinct = new Set(theirs.samples.map((v) => `${v.x},${v.y},${v.zoom}`)).size;
    table.push(
      `| ${trace.name} | ${theirs.samples.length} | ${distinct} | ${max.x.toExponential(1)} | ${max.y.toExponential(1)} | ${max.zoom.toExponential(1)} |`,
    );
    expect(distinct, 'the trace moves the viewport').toBeGreaterThan(1);
    expect(max.x, `${worst}\n${first}`).toBeLessThanOrEqual(0.5);
    expect(max.y, `${worst}\n${first}`).toBeLessThanOrEqual(0.5);
    expect(max.zoom, `${worst}\n${first}`).toBeLessThanOrEqual(1e-6);
    expect(ours.results).toEqual(theirs.results);
  });
}

test.afterAll(({ browserName }) => {
  console.log(`\n${browserName}\n| trace | samples | distinct | max dx | max dy | max dzoom |\n|---|---|---|---|---|---|\n${table.join('\n')}`);
});
