# WP-150: a flow must not be scrolled by the browser

Status: done
Requested by: agent-150 on 2026-12-23
Blocks: nothing listed, but a bug a keyboard user meets

## Need

An element with `overflow: hidden` has no scroll bars, but the browser still scrolls it to show an element that gets the focus. So with `autoPanOnNodeFocus` off, a Tab to a node outside scrolls the flow element itself: measured in Chromium, `scrollLeft` 1770 and `scrollTop` 1140 for a node at 2000, 1500. Nothing scrolls it back, and from then on the pane, the panels and every pointer position are off by that much.

React Flow has a `scroll` listener that sets the wrapper back to 0, 0. Here a listener outside the input pipeline is not allowed, and `overflow: clip` makes the element impossible to scroll in the first place.

## Smallest change that would work

```diff
--- a/packages/core/styles/base.css
+++ b/packages/core/styles/base.css
@@ -40,3 +40,3 @@
     height: 100%;
-    overflow: hidden;
+    overflow: clip;
     direction: ltr;
--- a/packages/core/styles/style.css
+++ b/packages/core/styles/style.css
@@ -40,3 +40,3 @@
     height: 100%;
-    overflow: hidden;
+    overflow: clip;
     direction: ltr;
--- a/packages/core/styles/xy-theme.css
+++ b/packages/core/styles/xy-theme.css
@@ -40,3 +40,3 @@
     height: 100%;
-    overflow: hidden;
+    overflow: clip;
     direction: ltr;
--- a/packages/primitives/styles/primitives.css
+++ b/packages/primitives/styles/primitives.css
@@ -15,3 +15,3 @@
     height: 100%;
-    overflow: hidden;
+    overflow: clip;
     direction: ltr;
```

And this test for `packages/core/src/lib/a11y/keyboard.browser.spec.ts`, which fails without the change. The page of the spec has the input it needs:

```ts
  it('is not scrolled by the browser when a node outside gets the focus', async () => {
    const { component, fixture, element, node } = await show();
    component.autoPan.set(false);
    await fixture.whenStable();
    node('far').focus();
    await fixture.whenStable();
    expect(component.viewport().viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect([element('wire-loom').scrollLeft, element('wire-loom').scrollTop]).toEqual([0, 0]);
  });
```

Tried on the branch and reverted. With it pass the style tests, the browser suite of the primitives, the one of the kit (with `"isolate": true`, which comes with WP-207), and 146 of the 147 required upstream tests of nodes, edges, pane and props in Chromium, Firefox and WebKit. In the last one the WebKit process crashed at its start (exit code 3221225477), which it also does now and then without the change.

## Alternatives considered

- A `scroll` listener of the input pipeline that resets the element, as upstream. More code in a bundle that is almost at its limit, and the content jumps for a frame.
- Do nothing: the auto-pan of US-150-13 is right without it, because the element cannot stay scrolled once the node is in the middle. Without the option it stays broken. A node that is partly visible is not scrolled by Chromium; I did not measure the other browsers.

## Meanwhile

Nothing waits. The gap is in the report.

## Outcome

Accepted 2026-12-24 as proposed.

Done, checked in the review of WP-310: see `packages/core/styles/base.css`.
