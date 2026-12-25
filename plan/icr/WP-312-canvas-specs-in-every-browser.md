# WP-312: the canvas specs in Firefox and WebKit

Status: done
Requested by: agent-312 on 2026-12-25
Blocks: nothing. `packages/renderers` is not one of the paths of WP-312

## Need

The brief of WP-312 asks whether the specs or the canvas are at fault, because 18 component specs of the canvas failed in Firefox and WebKit. On `2a47dc5` it is 1 of 53 in Firefox and 16 of 53 in WebKit. **All of them are faults of the specs. The canvas is right in all three browsers.**

| Specs | Browser | Why |
|---|---|---|
| 15, the pictures of `pixels.browser.spec.ts` | WebKit | the helper of the specs makes an `OffscreenCanvas`, which the WebKit of Playwright does not have on Windows. The library uses none |
| 1, "adds to the selection with the key for it" | WebKit | it presses Control. The WebKit of Playwright says that it runs on a Mac, and there the key is Meta, as upstream |
| 1, "sends SVG, and the canvas takes over after the hydration" | Firefox | it wants a colour to the last digit, and Firefox draws `176,176,182` instead of `177,177,183` |
| "has one tab stop", now and then | WebKit | it reads a style that is written with the next render, without waiting for it |

## Smallest change that would work

With this diff all 53 pass: in Chromium once, in Firefox twice and in WebKit twice (in a third run WebKit closed itself, which it does on this machine, and all 51 it got to passed). The pictures are held to the same tolerance in all three.

```diff
diff --git a/packages/renderers/canvas/hybrid.browser.spec.ts b/packages/renderers/canvas/hybrid.browser.spec.ts
index d0059f3..44ffc90 100644
--- a/packages/renderers/canvas/hybrid.browser.spec.ts
+++ b/packages/renderers/canvas/hybrid.browser.spec.ts
@@ -312,7 +312,9 @@ describe('server rendering', () => {
     await expect.poll(() => document.querySelectorAll('.angular-flow__edge')).toHaveLength(0);
     watching = false;
     expect(gaps).toEqual([]);
-    expect(ink(document.querySelector('canvas'), 250, 220)).toBe('177,177,183');
+    // The stroke of the theme, #b1b1b7. Firefox is one off, because a canvas keeps its colours multiplied by the opacity.
+    const [red = 0, green = 0, blue = 0] = ink(document.querySelector('canvas'), 250, 220).split(',').map(Number);
+    expect([red - 177, green - 177, blue - 183].every((difference) => Math.abs(difference) <= 1)).toBe(true);
     expect(document.querySelector('.angular-flow__node')).toBe(element);
     expect(problems).not.toHaveBeenCalled();
     app.destroy();
diff --git a/packages/renderers/canvas/keyboard.browser.spec.ts b/packages/renderers/canvas/keyboard.browser.spec.ts
index 01f7698..ebdfafa 100644
--- a/packages/renderers/canvas/keyboard.browser.spec.ts
+++ b/packages/renderers/canvas/keyboard.browser.spec.ts
@@ -57,7 +57,8 @@ it('has one tab stop with the number of edges, in front of the nodes', async ()
   await userEvent.tab();
   expect(document.activeElement).toBe(stop());
   expect(focused()).toBe('3 edges');
-  expect(stop()?.style.opacity).toBe('1');
+  // Written with the next render.
+  await expect.poll(() => stop()?.style.opacity).toBe('1');
   const description = document.getElementById(stop()?.getAttribute('aria-describedby') ?? '');
   expect(description?.textContent).toContain('arrow keys');
   await press('Tab');
diff --git a/packages/renderers/canvas/pictures.test-d.ts b/packages/renderers/canvas/pictures.test-d.ts
index 51212ed..1cabfae 100644
--- a/packages/renderers/canvas/pictures.test-d.ts
+++ b/packages/renderers/canvas/pictures.test-d.ts
@@ -18,7 +18,10 @@ export const screenshot = async (root: HTMLElement): Promise<ImageData> => {
   }
   const png = await browser.screenshot({ element, save: false });
   const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
-  const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
+  // Not every WebKit has an `OffscreenCanvas`.
+  const canvas = document.createElement('canvas');
+  Object.assign(canvas, { width: bitmap.width, height: bitmap.height });
+  const context = canvas.getContext('2d');
   if (!context) throw new Error('No context.');
   context.drawImage(bitmap, 0, 0);
   return context.getImageData(0, 0, bitmap.width, bitmap.height);
diff --git a/packages/renderers/canvas/pointer.browser.spec.ts b/packages/renderers/canvas/pointer.browser.spec.ts
index 8fdc582..e23efe5 100644
--- a/packages/renderers/canvas/pointer.browser.spec.ts
+++ b/packages/renderers/canvas/pointer.browser.spec.ts
@@ -219,10 +219,12 @@ describe('a finger, which does not hover', () => {
 it('adds to the selection with the key for it, and still clicks with the other', async () => {
   const { click, selected, settle, events } = await open();
   await click(160, 122);
-  await userEvent.keyboard('{Control>}');
+  // Playwright's WebKit says that it runs on a Mac, on every system.
+  const key = navigator.userAgent.includes('Mac') ? 'Meta' : 'Control';
+  await userEvent.keyboard(`{${key}>}`);
   await settle();
   await click(440, 122);
-  await userEvent.keyboard('{/Control}');
+  await userEvent.keyboard(`{/${key}}`);
   expect(selected()).toEqual(['ab', 'cd']);
   await click(300, 60);
   expect(selected()).toEqual([]);
```

`packages/renderers/webgl` makes an `OffscreenCanvas` in the same way (`webgl-page.test-d.ts`, `webgl.browser.spec.ts:461`). I did not run those specs in the other browsers.

## Alternatives considered

- Run these specs in all browsers in `pnpm verify`: that triples the time of the slowest unit tests. The end-to-end specs of the same pages run in all three already. Whoever changes the canvas can run `ng run extensions:test-browser --browsers webkit`.
