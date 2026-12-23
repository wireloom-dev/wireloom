# ADR-0018: How the packages are built and tested

Status: Accepted · Date: 2026-12-23

## Context

CLI 22.3 ships a first-party library builder, `@angular/build:library`, which reads the entry points from the `exports` field of `package.json` and needs no ng-packagr. The kernel is plain TypeScript without Angular and without a DOM.

## Decision

- `primitives` and `core` build with `@angular/build:library`. No blocking defect was found: primary and secondary entry points (nested ones too) and copied stylesheets produce a valid Angular Package Format, so `@angular/build:ng-packagr` is not used.
- `kernel` builds with plain `tsc` (`module: nodenext`, no `dom` library, no ambient types). `tools/build/build-libs.mjs` writes its published manifest. Relative imports in the kernel therefore end in `.js`.
- Applications and library builds resolve package names to `dist/` (`tsconfig.dist.json`); tests, lint and type check resolve them to sources (`tsconfig.json`).
- Angular packages are tested with `@angular/build:unit-test` (jsdom and Chromium targets). The kernel is tested with Vitest directly: the builder always sets up an Angular TestBed, which has no place in a test of a package that must run with no global defined.

## Consequences

- The kernel needs no Angular compiler to build or test, and its output runs in plain Node.
- A package build needs the packages below it built first (`pnpm build:libs` does it in order); a test does not.
- Coverage of an Angular directory is the union of its jsdom and browser runs, merged by `tools/build/coverage.mjs`.

## Alternatives considered

- **The library builder for the kernel too.** It would add an Angular compile and could let an Angular import compile.
- **The unit-test builder for the kernel** with a `node` environment: see above.
