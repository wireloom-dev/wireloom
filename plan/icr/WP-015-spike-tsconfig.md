# WP-015: keep spikes with their own dependencies out of `tsconfig.spike.json`

Status: done
Requested by: agent-015 on 2026-12-23
Blocks: nothing

## Need

On `main`, `pnpm exec ng build spike --browser=spikes/<mine>/main.ts ...` fails for every spike: `tsconfig.spike.json`
includes `spikes/**/*.ts`, and `spikes/017-agent-interfaces` has its own workspace and lockfile, so its imports
(`@a2ui/*`, `zod`) do not resolve from the root. The build also reports type errors in files of
`spikes/010-dynamic-hosting`. The documented build commands of the WP-015 and WP-016 reports depend on this file.

## Smallest change that would work

In `tsconfig.spike.json`:

```json
"exclude": ["spikes/010-dynamic-hosting/**", "spikes/017-agent-interfaces/**"]
```

provided those two spikes are built with their own settings; otherwise every spike gets its own tsconfig, as here.

## Alternatives considered

Doing nothing: anyone rerunning an older spike has to add a tsconfig first.

## Meanwhile

`spikes/015-native-panzoom/tsconfig.json` includes only this spike, and the build passes `--ts-config`.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `tsconfig.spike.json`.
