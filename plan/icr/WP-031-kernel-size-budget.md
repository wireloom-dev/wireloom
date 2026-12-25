# WP-031: a larger size budget for the kernel

Status: done
Requested by: agent-031 on 2026-12-23
Blocks: the gate `size budget` of `pnpm verify`, and with it the Definition of Done

## Need
`pnpm run size` fails: the kernel entry has 37,169 B, minified and compressed, of 30,000 B. Measured on `main` at efd948b with this work package on top. Without `lib/tools` the same build has about 28.9 KB, so the budget was nearly used up before. The tools directory adds about 8.2 KB, of which about 3.2 KB are the model schemas with the descriptions the story asks for.

The budget dates from WP-000, before the kernel had code or a tools directory. It counts the whole entry point. An application that imports one function of the kernel gets none of the tools: a bundle of `getBezierPath` holds no schema.

## Smallest change that would work
In `tools/build/size-budgets.json`: `"kernel": 42000`. That leaves about 5 KB for the stubs still open (keys, minimap, toolbars), and can be ratcheted down after wave 1.

## Alternatives considered
- Shorten the descriptions: they are 3.2 KB at most, and 7.2 KB would have to go.
- An entry point of its own, `@wireloom/kernel/tools`: keeps the main entry near 29 KB and shows the cost where it arises. It changes the public API, `public-api.ts` and the build, so it is a decision for the integrator.

## Meanwhile
Nothing was changed outside the paths of the work package. Every other gate was run.

## Outcome

Accepted 2026-12-23 with a second budget. `kernel` is 42000. `kernel-without-tools` is new, 34000: the entry point without what `lib/tools` exports, 29.0 KB today, so the tools cannot leak into an application that uses none. The room is for the stubs that are still open. No entry point of its own: the measurement shows that an application pays only for what it imports.

Done, checked in the review of WP-310: see `tools/build/size-budgets.json`.
