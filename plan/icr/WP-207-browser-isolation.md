# WP-207: a page of its own for every browser spec

Status: done
Requested by: agent-207 on 2026-12-23
Blocks: a dependable `pnpm verify`. `core:test-browser` fails in some runs, also without the files of WP-207

## Need

`ng run core:test-browser` runs all specs in one page (`isolate` is false by default), and specs that render on the
server leave something behind in it:

- `NG0511: Event replay was skipped for APP_ID "ng"`: the second spec that hydrates finds the event contract taken. The
  specs that expect no warning fail when they are not first: `background.browser.spec.ts` or
  `portals/hydration.browser.spec.ts`, depending on the order.
- `renderApplication` copies the DOM of the server over the globals (`Object.assign(globalThis, domino.impl)`). After
  that `node instanceof Node` is false, and `fixture.debugElement` is null in every spec that follows.

With the specs of WP-207 left out, 3 of 3 runs failed on this branch, always in `background.browser.spec.ts`.

## Smallest change that would work

`angular.json`, both `test-browser` targets. Tried locally and reverted: `core` passed 5 of 5 runs with 63 tests,
`primitives` 2 of 2 with 70, in about the time it took before.

```diff
@@ -256,6 +256,7 @@
             "coverageExclude": ["**/*.spec.ts", "**/*.test-d.ts", "**/public-api.ts", "**/index.ts"],
             "include": ["**/*.browser.spec.ts"],
             "browsers": ["chromium"],
+            "isolate": true,
             "headless": true
           }
         }
@@ -323,6 +324,7 @@
             "coverageExclude": ["**/*.spec.ts", "**/*.test-d.ts", "**/public-api.ts", "**/index.ts"],
             "include": ["**/*.browser.spec.ts"],
             "browsers": ["chromium"],
+            "isolate": true,
             "headless": true
           }
         }
```

## Alternatives considered

An `APP_ID` per spec and the globals put back by each of the 13 specs that render on the server. That is work in
paths of many packages, and the next spec has to know about it.

## Meanwhile

The two browser specs of WP-207 put `Node` back themselves (`beforeAll`). That can go with this change. The hydration
specs are not mine and still fail in some runs.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `angular.json`.
