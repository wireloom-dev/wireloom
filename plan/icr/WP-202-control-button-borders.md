# WP-202: separators between the buttons an application adds to the controls

Status: done
Requested by: agent-202 on 2026-12-23
Blocks: nothing, a look. With two or more `<wl-control-button>` there is no line between them

## Need

The stylesheet of upstream draws a line under every `.angular-flow__controls-button` but the `:last-child`. A button
of `<wl-control-button>` is the only child of that element, so it is always the last one. The element has
`display: contents`, so sizes and layout are those of upstream. The built-in buttons are direct children and are right.

## Smallest change that would work

Tried: `node --test "tools/styles/*.test.mjs"` passes with it (17 of 17), and in Chromium the added buttons then have
the lines, in both orientations. Then reverted.

```diff
diff --git a/packages/core/styles/style.css b/packages/core/styles/style.css
index 76e420b..f160026 100644
--- a/packages/core/styles/style.css
+++ b/packages/core/styles/style.css
@@ -642,6 +642,23 @@
   .angular-flow__controls.horizontal .angular-flow__controls-button:last-child {
     border-right: none;
   }
+
+  /* A button of the application is inside `<wl-control-button>`, so it is always the last child there. */
+  .angular-flow__controls.vertical wl-control-button:not(:last-child) > .angular-flow__controls-button {
+    border-bottom: 1px solid
+      var(
+        --xy-controls-button-border-color-props,
+        var(--xy-controls-button-border-color, var(--xy-controls-button-border-color-default))
+      );
+  }
+
+  .angular-flow__controls.horizontal wl-control-button:not(:last-child) > .angular-flow__controls-button {
+    border-right: 1px solid
+      var(
+        --xy-controls-button-border-color-props,
+        var(--xy-controls-button-border-color, var(--xy-controls-button-border-color-default))
+      );
+  }
 }
 
 @layer xyflow {
diff --git a/packages/core/styles/xy-theme.css b/packages/core/styles/xy-theme.css
index 311e640..6bde43f 100644
--- a/packages/core/styles/xy-theme.css
+++ b/packages/core/styles/xy-theme.css
@@ -836,6 +836,23 @@
   .angular-flow__controls.horizontal .angular-flow__controls-button:last-child {
     border-right: none;
   }
+
+  /* A button of the application is inside `<wl-control-button>`, so it is always the last child there. */
+  .angular-flow__controls.vertical wl-control-button:not(:last-child) > .angular-flow__controls-button {
+    border-bottom: 1px solid
+      var(
+        --xy-controls-button-border-color-props,
+        var(--xy-controls-button-border-color, var(--xy-controls-button-border-color-default))
+      );
+  }
+
+  .angular-flow__controls.horizontal wl-control-button:not(:last-child) > .angular-flow__controls-button {
+    border-right: 1px solid
+      var(
+        --xy-controls-button-border-color-props,
+        var(--xy-controls-button-border-color, var(--xy-controls-button-border-color-default))
+      );
+  }
 }
 
 @layer xyflow {
diff --git a/tools/styles/check-drift.mjs b/tools/styles/check-drift.mjs
index 4ee612c..3f2cf7c 100644
--- a/tools/styles/check-drift.mjs
+++ b/tools/styles/check-drift.mjs
@@ -17,7 +17,11 @@ import { readStylesheet } from './css.mjs';
 export const FILES = ['style.css', 'base.css', 'xy-theme.css'];
 
 /** Selectors of the kit that upstream's React stylesheets do not have, on purpose. */
-const OWN = ['.angular-flow__edge-label'];
+const OWN = [
+  '.angular-flow__edge-label',
+  '.angular-flow__controls.vertical wl-control-button:not(:last-child) > .angular-flow__controls-button',
+  '.angular-flow__controls.horizontal wl-control-button:not(:last-child) > .angular-flow__controls-button',
+];
 const isOwn = (fact) => OWN.some((selector) => fact.startsWith('selector ') && fact.endsWith(` ${selector}`));
 
 const root = fileURLToPath(new URL('../../', import.meta.url));
```

## Alternatives considered

A selector as `wl-control-button` (on a `button`) would need no CSS and would break the public API of the brief.
Doing nothing costs the lines between added buttons.

## Meanwhile

Everything else works. A single added button looks as upstream.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/core/styles/style.css`.
