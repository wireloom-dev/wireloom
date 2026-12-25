# WP-207: a test target for the examples application, with one consumer test per harness

Status: done
Requested by: agent-207 on 2026-12-23
Blocks: "the examples app has at least one consumer-style test per harness that uses only the public testing API" (US-207-06)

## Need

The examples application has no test target, and `apps/examples` and `angular.json` are not paths of this work package.
The application resolves the packages from `dist/`, so its tests are also the check that an application can import
`@wireloom/core/testing` by name from the built package.

## Smallest change that would work

Tried locally on this branch and reverted: 4 tests passed against `dist/`, ESLint and Prettier were clean.

1. `angular.json`, project `examples`:

```diff
@@ -32,6 +32,14 @@
           },
           "defaultConfiguration": "production"
         },
+        "test": {
+          "builder": "@angular/build:unit-test",
+          "options": {
+            "buildTarget": "examples:build:development",
+            "tsConfig": "apps/examples/tsconfig.spec.json",
+            "watch": false
+          }
+        },
         "serve": {
           "builder": "@angular/build:dev-server",
           "options": {
```

2. `apps/examples/tsconfig.spec.json`, new:

```jsonc
/* The tests of the examples see the built packages, as the tests of an application do. */
{
  "extends": "./tsconfig.app.json",
  "compilerOptions": {
    "types": ["vitest/globals"]
  },
  "include": ["src/**/*.spec.ts"],
  "exclude": []
}
```

3. `tools/build/test.mjs`, before `checkCoverage(reports)`. `verify` builds the packages in the stage before:

```js
// Against the built packages, as an application. Examples are not measured.
run(bin('ng test examples'));
```

4. `apps/examples/src/app/harnesses.spec.ts`, new:

```ts
// The testing entry point, used as an application uses it: against the built packages, with nothing else of
// the library, on pages of this application.
import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import EdgesGeneral from './generic-tests/edges/general/general';
import NodesGeneral from './generic-tests/nodes/general/general';

function open<Page>(page: Type<Page>) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(page);
  return { page: fixture.componentInstance, flow: FlowHarness.find(fixture) };
}

it('FlowHarness connects two nodes, selects with a rectangle and moves the view', async () => {
  const { page, flow } = open(NodesGeneral);
  await flow.connect({ source: 'Node-3', target: 'Node-4' });
  expect(page.edges().at(-1)).toMatchObject({ id: 'test-edge-1', source: 'Node-3', target: 'Node-4' });
  await flow.marquee({ x: -110, y: 90 }, { x: 260, y: 150 });
  expect(flow.nodes().flatMap((node) => (node.isSelected() ? [node.id] : []))).toEqual(['Node-2', 'Node-3']);
  const { x, y } = flow.viewport();
  await flow.pan({ x: 20, y: 10 });
  expect(flow.viewport()).toMatchObject({ x: x + 20, y: y + 10 });
});

it('NodeHarness drags a node, by its drag handle if it has one, and not one that is fixed', async () => {
  const { page, flow } = open(NodesGeneral);
  for (const id of ['Node-1', 'drag-handle', 'notDraggable']) await flow.node(id).drag({ x: 30, y: 10 });
  const positions = page.nodes().filter(({ id }) => ['Node-1', 'drag-handle', 'notDraggable'].includes(id));
  expect(positions.map(({ position }) => position)).toEqual([
    { x: 30, y: 10 },
    { x: 230, y: 10 },
    { x: 0, y: 400 },
  ]);
});

it('EdgeHarness selects an edge, unless it cannot be selected', async () => {
  const { flow } = open(EdgesGeneral);
  await flow.edge('animated-edge').click();
  expect(flow.edge('animated-edge').isSelected()).toBe(true);
  await flow.edge('not-selectable-edge').click();
  expect(flow.edge('not-selectable-edge').isSelected()).toBe(false);
});

it('HandleHarness does not connect a node that is not connectable', async () => {
  const { page, flow } = open(NodesGeneral);
  const before = page.edges();
  const handle = flow.node('notConnectable').handle('target');
  expect(handle.isConnectable()).toBe(false);
  await flow.node('Node-1').handle('source').connectTo(handle);
  expect(page.edges()).toEqual(before);
});
```

## Alternatives considered

Only the specs in `packages/core/testing`. They are written as an application writes them, but they resolve the
sources, so a missing export of the built package would not be seen.

## Meanwhile

`packages/core/testing/application.test-d.ts` tests a small application with the public testing API only, under jsdom
and in Chromium, and `packages/primitives/testing/harnesses.spec.ts` does the same for a headless one.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `angular.json`.
