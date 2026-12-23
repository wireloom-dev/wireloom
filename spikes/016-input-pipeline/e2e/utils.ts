// Ported from xyflow tests/playwright/e2e/utils.ts at 510a0c4 (MIT, webkid GmbH).
import type { Locator } from '@playwright/test';

export const FRAMEWORK = 'angular';

export async function getTransform(element: Locator) {
  const [x, y, scale] = (await element.evaluate((el) => (el as HTMLElement).style.transform)).match(/[\d.]+/g) ?? [];
  return { translateX: Number(x), translateY: Number(y), scale: Number(scale) };
}
