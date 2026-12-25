# WP-003: hand the examples application to the generated routes, and name the parity command

Status: done
Requested by: agent-003 on 2026-12-23
Blocks: US-003-03, last criterion ("no hand-edited route file exists"), and the command name of US-003-06

## Need
`app.routes.ts` and `home.ts` are shared paths. The route `''` they declare hides the overview of the shell, and the
file is the one route table left that somebody edits by hand. `package.json` has no `e2e:parity`.

## Smallest change that would work
1. `apps/examples/src/app/app.routes.ts` becomes the following, and `home.ts` is deleted. `/` then redirects to
   `/examples`, the overview; `/empty` stays, because `e2e/parity/empty.spec.ts` of WP-001 opens it.

   ```ts
   import type { Routes } from '@angular/router';
   import { Empty } from './empty';
   import { exampleRoutes } from './examples.generated';

   export const routes: Routes = [{ path: 'empty', component: Empty }, ...exampleRoutes];
   ```

   To lose the last hand-written route too, move `Empty` to a page of its own, `generic-tests/flow/empty/empty.ts`,
   and change the address in `empty.spec.ts`. It uses the headless directives, which the brief of WP-003 keeps out of
   its pages, so this is your call.
2. `package.json`: `"e2e:parity": "node e2e/parity/run.mjs"`.

`tools/build/verify.mjs` needs nothing: the upstream suite is part of `pnpm e2e`.

## Alternatives considered
Do nothing: every page is served and every gate works. `/` keeps showing the button of WP-000, and the report is
printed by `node e2e/parity/run.mjs --report`.

## Meanwhile
Nothing waits. No spec opens `/` any more, so the change cannot break one.

## Outcome

Accepted 2026-12-23. `Empty` keeps its route beside the generated ones; no page is added to that file by hand.

Done, checked in the review of WP-310: see `apps/examples/src/app/app.routes.ts`.
