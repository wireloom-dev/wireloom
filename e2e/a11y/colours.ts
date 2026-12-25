import type { Page } from '@playwright/test';

/** A colour as the browser paints it: red, green and blue from 0 to 255. */
export type Colour = readonly number[];

/** What a property paints on the first element that matches, over a white or black page. */
export function paint(page: Page, selector: string, property: string): Promise<Colour> {
  return page
    .locator(selector)
    .first()
    .evaluate((element, name) => {
      const style = getComputedStyle(element);
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('There is no canvas.');
      const page = getComputedStyle(document.documentElement).backgroundColor;
      const isDark = matchMedia('(prefers-color-scheme: dark)').matches;
      for (const colour of [isDark ? '#121212' : '#fff', page, style.getPropertyValue(name)]) {
        context.fillStyle = colour;
        context.fillRect(0, 0, 1, 1);
      }
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
    }, property);
}

/** The relative luminance of WCAG 2. */
function luminance(colour: Colour): number {
  const [red = 0, green = 0, blue = 0] = colour.map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The contrast ratio of WCAG 2, from 1 to 21. */
export function contrast(a: Colour, b: Colour): number {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((first, second) => second - first);
  return (light + 0.05) / (dark + 0.05);
}
