# WP-017: AG-UI and A2UI packages in the spike directory (record)

Status: done
Requested by: agent-017 on 2026-12-23
Blocks: nothing

## Need
The AG-UI and A2UI parts of the spike need third-party packages. The integrator pre-approved adding them inside the spike directory.

## What was done
`spikes/017-agent-interfaces` is its own pnpm workspace with its own `package.json` and `pnpm-lock.yaml`. **No root file, no root lockfile and no library package changed.** Added there: `@ag-ui/core` and `@ag-ui/client` 1.0.7, `@a2ui/angular` 0.20.0, `@a2ui/web_core` 0.19.0, `@a2ui/markdown-it` 0.2.7, `zod` 3.25.76; Angular, rxjs, express and the test tools at the versions the root already pins (a second copy was needed so that the A2UI packages and the application share one Angular).

Two overrides, in the spike's `pnpm-workspace.yaml` only: `rxjs` 7.8.2 (the AG-UI client pins 7.8.1) and `@a2ui/web_core>zod` 3.25.76 (the package declares zod 4 and needs zod 3).

## For the integrator
The peer ranges of the two plugin packages are in `docs/adr/proposed/WP-017-agent-tools.md`, sections 4 and 5. The zod defect of `@a2ui/web_core` is worth reporting upstream; nothing was sent anywhere.

## Outcome
Pre-approved in the hand-over of the work package.
