import { expect, test, type Page } from '@playwright/test';
import { LIBRARIES, type Library } from './flow-page';
import { url } from './settings';

const SIZE = 30;

/** What is in the DOM after the last script of a frame, just before the browser paints it. */
interface Frame {
  /** The first node: the flow is another one when it is. */
  readonly first: string;
  readonly nodes: number;
  readonly hidden: number;
  readonly edges: number;
  readonly viewport: string;
}

declare global {
  interface Window {
    /** Every look the flow had, in order. */
    looks: Frame[];
  }
}

/** Looks at every frame from now on. */
async function watch(page: Page, prefix: string): Promise<void> {
  await page.evaluate((name) => {
    window.looks = [];
    const all = (part: string) => [...document.querySelectorAll<HTMLElement>(`.${name}__${part}`)];
    const look = () => {
      // Observed anew in each frame, it is told after all that the libraries do in theirs.
      const observer = new ResizeObserver(() => {
        observer.disconnect();
        const nodes = all('node');
        const viewport = all('viewport')[0];
        if (nodes.length === 0 || !viewport) return;
        const frame: Frame = {
          first: nodes[0]?.dataset['id'] ?? '',
          nodes: nodes.length,
          hidden: nodes.filter((node) => getComputedStyle(node).visibility !== 'visible').length,
          edges: all('edge-path').length,
          viewport: getComputedStyle(viewport).transform,
        };
        if (JSON.stringify(frame) !== JSON.stringify(window.looks.at(-1))) window.looks.push(frame);
      });
      observer.observe(document.documentElement);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, prefix);
}

/** Presses a button and returns what was seen until nothing has changed for a while. */
async function looksAfter(page: Page, action: 'mount' | 'replace', first: string): Promise<Frame[]> {
  const before = await page.evaluate(() => window.looks.length);
  await page.locator(`[data-action="${action}"]`).click();
  await page.waitForFunction((id) => window.looks.at(-1)?.first === id && window.looks.at(-1)?.hidden === 0, first);
  await page.waitForTimeout(300);
  return page.evaluate((from) => window.looks.slice(from), before);
}

const IDENTITY = 'matrix(1, 0, 0, 1, 0, 0)';

// React Flow as well: it shows that the test asks for nothing special.
for (const library of LIBRARIES) {
  test.describe(library, () => {
    const prefix: Record<Library, string> = { wireloom: 'angular-flow', 'react-flow': 'react-flow' };

    for (const view of ['fit', 'fitted']) {
      test(`draws new nodes once and as they stay, view ${view}`, async ({ page }) => {
        await page.goto(`${url}${library}/?size=${String(SIZE)}&view=${view}`);
        await watch(page, prefix[library]);

        // A flow that was not there, and nodes of a size nobody knows.
        const mounted = await looksAfter(page, 'mount', 'a-0');
        expect(mounted).toEqual([
          { first: 'a-0', nodes: SIZE, hidden: 0, edges: 24, viewport: mounted.at(-1)?.viewport },
        ]);
        expect(mounted[0]?.viewport).not.toBe(IDENTITY);

        // Others in their place.
        const replaced = await looksAfter(page, 'replace', 'b-0');
        expect(replaced).toEqual([{ ...mounted[0], first: 'b-0' }]);
      });
    }
  });
}
