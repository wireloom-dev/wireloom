// What the engines deliver for synthetic input, and whether the transform is new right after an input event.
import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page, query = '') => {
  await page.goto(`/tests/generic/pane/general${query}`);
  await page.waitForSelector('[data-id="first-edge"]', { state: 'attached' });
};
const transform = (page: Page) => page.locator('.angular-flow__viewport').evaluate((el: HTMLElement) => el.style.transform);

test('wheel events an engine reports', async ({ page, browserName }) => {
  await open(page);
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    addEventListener('wheel', (e) => seen.push(`mode=${e.deltaMode} dx=${e.deltaX} dy=${e.deltaY} ctrl=${e.ctrlKey}`), true);
  });
  await page.mouse.move(600, 300);
  await page.mouse.wheel(0, 100);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 10);
  await page.keyboard.up('Control');
  await expect.poll(() => page.evaluate(() => (window as unknown as { seen: string[] }).seen.length)).toBe(2);
  console.log(browserName, await page.evaluate(() => (window as unknown as { seen: string[] }).seen));
});

for (const mode of ['direct', 'binding']) {
  test(`transform read after input, ${mode} write`, async ({ page, browserName }) => {
    // 40 rounds of real input; slow in WebKit on a busy machine.
    test.setTimeout(120_000);
    await open(page, mode === 'binding' ? '?write=binding' : '');
    // In the same task as the event.
    const sameTask = await page.evaluate(() => {
      const view = document.querySelector<HTMLElement>('.angular-flow__viewport')!;
      const before = view.style.transform;
      const init = { clientX: 600, clientY: 300, deltaY: 100, bubbles: true, cancelable: true };
      view.parentElement!.dispatchEvent(new WheelEvent('wheel', init));
      return view.style.transform !== before;
    });
    // In the next protocol message after real input, as the upstream tests read it.
    let wheel = 0;
    let drag = 0;
    const runs = 40;
    for (let i = 0; i < runs; i++) {
      const before = await transform(page);
      await page.mouse.move(600, 300);
      await page.mouse.wheel(0, i % 2 ? 100 : -100);
      if ((await transform(page)) !== before) wheel++;
      // Let the wheel gesture end before the next one.
      await page.waitForTimeout(20);
      await page.mouse.down();
      const grabbed = await transform(page);
      await page.mouse.move(600 + (i % 2 ? 40 : -40), 320);
      if ((await transform(page)) !== grabbed) drag++;
      // Back to the start, or the nodes drift under the pointer and take the drag.
      await page.mouse.move(600, 300);
      await page.mouse.up();
    }
    console.log(`${browserName} ${mode}: same task ${sameTask}; new after mouse.wheel ${wheel}/${runs}, after mouse.move ${drag}/${runs}`);
    expect(sameTask).toBe(mode === 'direct');
  });
}
