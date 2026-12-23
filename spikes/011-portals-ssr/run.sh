#!/bin/sh
# Builds the spike, then runs the unit tests and the hydration matrix. `sh run.sh [--optimization]`
set -e
here=$(dirname "$0")
root=$here/../..
export NG_CLI_ANALYTICS=false CI=1
(cd "$here" && node ../../node_modules/@angular/cli/bin/ng.js build portals "$@")
(cd "$root" && node node_modules/@angular/cli/bin/ng.js test spike --include="011-portals-ssr/**/*.spec.ts")
(cd "$root" && node node_modules/@playwright/test/cli.js test -c spikes/011-portals-ssr/playwright.config.ts)
(cd "$root" && node node_modules/typescript/bin/tsc -p tsconfig.spike.json --noEmit)
