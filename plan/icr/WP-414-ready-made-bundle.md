# WP-414: a ready-made bundle of the custom element

Status: accepted
Requested by: agent-414 on 2026-12-24
Blocks: nothing

## Need
A team without Angular is who the element is for, and it cannot use `@wireloom/elements` by a plain import. Angular packages are published partially compiled, so a bundler has to run the Angular linker. The guide has a script for it, with esbuild and `@angular/compiler-cli`, and the end to end tests run that very script. It works, and it is one build step more than such a team expects.

## Smallest change that would work
The package ships a second file, for example `@wireloom/elements/bundle.js` with `bundle.css`: the element with `Background`, `Controls` and `MiniMap`, Angular included, linked and minified. It needs a step in `tools/build/build-libs.mjs`, an entry in the `exports`, a budget, and a decision which parts and plugins are in it. The script in `apps/docs/src/samples/plugins/elements/build-element.mjs` does the work already.

The package is still `"private": true` as well; whoever publishes the extensions has to change that.

## Alternatives considered
Only the script, as now: the bundle has exactly the parts and plugins the host needs.

## Meanwhile
The guide describes the script.

## Outcome

Accepted for later, as a note of WP-322, where the packages are prepared for publishing. Until then the script of the guide. Decided since: not in 1.0, because `@wireloom/elements` is not published with it.
