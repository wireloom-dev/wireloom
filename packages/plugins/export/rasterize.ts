import type { Drawing } from './draw-picture';

/** How often a picture with images in it is drawn at least, and how long to wait in between. */
const rounds = 3;
const pause = 50;

/** WebKit begins to read the images inside a picture when it draws it, and leaves them out until they are there. */
const hasImages = (text: string): boolean => text.includes('url("data:') || text.includes('src="data:');

const svg = (width: number, height: number): string => `width="${String(width)}" height="${String(height)}"`;
const html = '<div xmlns="http://www.w3.org/1999/xhtml"';

/** A box of 40 pixels with a shadow that ends 6 pixels beside it. */
const shadow = `<svg xmlns="http://www.w3.org/2000/svg" ${svg(60, 60)}><foreignObject ${svg(60, 60)}>${html} style="width:40px;height:40px;box-shadow:0 0 6px"></div></foreignObject></svg>`;

async function load(text: string): Promise<HTMLImageElement> {
  const image = new Image();
  const loaded = new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => {
      reject(new Error('The browser cannot draw the picture. Does its Content-Security-Policy allow `img-src data:`?'));
    };
  });
  // Not a `blob:` address: a canvas with such an image cannot be read in Chromium and in WebKit.
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  await loaded;
  return image;
}

function draw(page: Document, image: HTMLImageElement, width: number, height: number): CanvasRenderingContext2D {
  // eslint-disable-next-line no-restricted-syntax -- never on the page; not every browser has an OffscreenCanvas
  const canvas = page.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no context');
  context.drawImage(image, 0, 0, width, height);
  return context;
}

/**
 * Draws a picture into a PNG file.
 *
 * @param page - the document
 * @param drawing - the picture
 * @param ratio - how many pixels of the result there are for one of the picture
 * @param wait - returns after some milliseconds
 */
export async function rasterize(
  page: Document,
  drawing: Drawing,
  ratio: number,
  wait: (delay: number) => Promise<unknown>,
): Promise<Blob> {
  const size = svg(drawing.width, drawing.height);
  const pixels = (length: number): number => Math.max(1, Math.round(length * ratio));
  const [width, height] = [pixels(drawing.width), pixels(drawing.height)];
  let { text } = drawing;
  // WebKit draws a shadow without its soft end when an image is enlarged. There the picture itself is made larger.
  // The other browsers place text better without it, so it is measured: 5 pixels beside the box is almost nothing.
  if (ratio !== 1 && (draw(page, await load(shadow), 120, 120).getImageData(90, 40, 1, 1).data[3] ?? 0) > 99) {
    text = text
      .replace(`${size} viewBox="0 0 ${String(drawing.width)} ${String(drawing.height)}"`, svg(width, height))
      .replace(`${size}>${html}`, `${svg(width, height)}>${html} style="zoom:${String(ratio)}"`);
  }
  const image = await load(text);
  try {
    if (hasImages(text)) {
      // Small and distorted ones are enough to see whether something is still coming.
      const small = (): string => draw(page, image, 512, 512).canvas.toDataURL();
      let last = '';
      let next = small();
      for (let round = 1; round < rounds || (next !== last && round < 10 * rounds); round += 1) {
        await wait(pause);
        last = next;
        next = small();
      }
    }
    const { canvas } = draw(page, image, width, height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('no file'));
      });
    });
  } catch (cause) {
    throw new Error(
      `The browser cannot make a PNG file of ${String(width)} by ${String(height)} pixels. Try a smaller pixelRatio.`,
      { cause },
    );
  }
}
