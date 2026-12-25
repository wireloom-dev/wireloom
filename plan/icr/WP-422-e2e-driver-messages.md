# WP-422: the browser suites let the graphics driver of the test browser speak

Status: done
Requested by: agent-422 on 2026-12-25
Blocks: "webgl-edges" in `e2e/examples` and in `e2e/ssr/examples.spec.ts`, in Chromium

## Need

Chromium as Playwright starts it has no graphics card and runs WebGL in software. It then writes to the console of a page that shows a WebGL canvas, up to four times:

```
[.WebGL-0x404003e7200]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels
```

The library reads no pixels: it is the browser that reads the canvas to show the page. It comes on every page with WebGL, and nothing in the page can switch it off. The layer asks for WebGL on a graphics card only (`failIfMajorPerformanceCaveat`), but this Chromium is started with software WebGL allowed and says yes. Firefox, WebKit and Chromium with a graphics card write nothing.

`e2e/examples/support.ts` and `e2e/ssr/expect-hydrates.ts` fail for every message. Both are gates and not mine.

## Smallest change that would work

Only this message of the driver, by its beginning, and only the kind "Performance". Errors of WebGL begin in another way and still fail.

```diff
--- a/e2e/examples/support.ts
+++ b/e2e/examples/support.ts
@@
+/** What Chromium without a graphics card says about itself when it shows a canvas with WebGL. */
+const DRIVER = /^\[\.WebGL-0x[0-9a-f]+\]GL Driver Message \(OpenGL, Performance, /;
+
 export const test = base.extend<{ silent: undefined }>({
@@
-      page.on('console', (message) => output.push(`${message.type()}: ${message.text()}`));
+      page.on('console', (message) => {
+        if (!DRIVER.test(message.text())) output.push(`${message.type()}: ${message.text()}`);
+      });
--- a/e2e/ssr/expect-hydrates.ts
+++ b/e2e/ssr/expect-hydrates.ts
@@
 const ANGULAR = /^Angular (hydrated|is running in development mode)/;
+/** What Chromium without a graphics card says about itself when it shows a canvas with WebGL. */
+const DRIVER = /^\[\.WebGL-0x[0-9a-f]+\]GL Driver Message \(OpenGL, Performance, /;
@@
-    if (heeds(message) && !ANGULAR.test(message.text())) output.push(textOf(message));
+    const text = message.text();
+    if (heeds(message) && !ANGULAR.test(text) && !DRIVER.test(text)) output.push(textOf(message));
```

## Alternatives considered

- The example starts with SVG: then the suites would never see a page with WebGL, which is what they are for.
- Start Chromium with `--disable-software-rasterizer`: then WebGL is not tested at all on a machine without a graphics card.

## Meanwhile

I ran both suites with the change in the working tree. It is not committed, so on the branch alone the tests of `webgl-edges` fail in Chromium with this message and nothing else. The report has the results.

## Outcome

Applied as proposed. Only messages of the driver of the kind "Performance" are left out.
