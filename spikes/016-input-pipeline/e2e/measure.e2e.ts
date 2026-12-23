/** US-016-03: what a sample costs at 10k nodes, and whether the transform needs a write in the handler. */
import { expect, test } from '@playwright/test';

test('cost per sample at 10k nodes', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/bench?n=10000');
  await expect(page.locator('.angular-flow__node')).toHaveCount(10_000, { timeout: 120_000 });
  const result = await page.evaluate(async () => {
    const flow = document.querySelector('af-flow')!;
    const last = [...flow.querySelectorAll('.angular-flow__node')].at(-1)!;
    const send = (element: Element, type: string, x: number, y: number) =>
      element.dispatchEvent(
        new PointerEvent(type, { bubbles: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, clientX: x, clientY: y }),
      );
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
    const time = (runs: number, run: (i: number) => void) => {
      const start = performance.now();
      for (let i = 0; i < runs; i++) run(i);
      return (performance.now() - start) / runs;
    };
    const resolveAndDown = time(200, () => {
      send(last, 'pointerdown', 10, 10);
      send(last, 'pointerup', 10, 10);
    });
    const pane = flow.querySelector('.angular-flow__pane')!;
    send(pane, 'pointerdown', 500, 500);
    send(pane, 'pointermove', 520, 520);
    const panSample = time(500, (i) => send(pane, 'pointermove', 520 + (i % 50), 520));
    const panFrames: number[] = [];
    for (let i = 0; i < 10; i++) {
      const start = performance.now();
      send(pane, 'pointermove', 500 + i, 500);
      await nextFrame();
      panFrames.push(performance.now() - start);
    }
    send(pane, 'pointerup', 500, 500);
    await nextFrame();
    send(last, 'pointerdown', 10, 10);
    send(last, 'pointermove', 30, 30);
    const dragSample = time(30, (i) => send(last, 'pointermove', 30 + i, 30));
    send(last, 'pointerup', 60, 30);
    const median = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1]!;
    return { resolveAndDown, panSample, panFrame: median(panFrames), dragSample };
  });
  console.log(`MEASURE ${test.info().project.name} ${JSON.stringify(result, (_, v) => (typeof v === 'number' ? Number(v.toFixed(3)) : v))}`);
  expect(result.panSample).toBeLessThan(5);
});

for (const direct of [1, 0]) {
  test(`transform read right after a move, direct=${direct}`, async ({ page }) => {
    await page.goto(`/env/plain?direct=${direct}`);
    await page.locator('.angular-flow__node').first().waitFor();
    const viewport = page.locator('.angular-flow__viewport');
    await page.mouse.move(600, 500);
    await page.mouse.down();
    let stale = 0;
    for (let i = 1; i <= 50; i++) {
      await page.mouse.move(600 + i * 2, 500 + i);
      const transform = await viewport.evaluate((el) => (el as HTMLElement).style.transform);
      if (transform !== `translate(${i * 2}px, ${i}px) scale(1)`) stale++;
    }
    await page.mouse.up();
    console.log(`STALE ${test.info().project.name} direct=${direct} ${stale}/50`);
    if (direct) expect(stale).toBe(0);
  });
}
