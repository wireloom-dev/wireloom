# WP-419: a notice of Lit in the development build

Status: done
Requested by: agent-419 on 2026-12-24
Blocks: `e2e/ssr/examples.spec.ts` for the three pages of the A2UI plugin, and the page `/guides/plugins-a2ui` in the documentation suite

## Need

The renderer of A2UI brings Lit. In a development build Lit says once in the browser: "Lit is in dev mode. Not recommended for production! See https://lit.dev/msg/dev-mode for more information." Both suites load a development build and let nothing pass on the console. The notice is right and not ours, and a production build does not have it.

Nothing else is found on these pages: their nodes come from the server, and they hydrate in place.

## Smallest change that would work

`e2e/ssr/known-findings.ts`, next to `NO_WEBMCP`:

```ts
/** What Lit says once in a development build. The renderer of A2UI brings it. */
const LIT_IN_DEVELOPMENT =
  'problems: Lit is in dev mode. Not recommended for production! See https://lit.dev/msg/dev-mode for more information.';
```

and in `KNOWN`:

```ts
  'examples/a2ui-answer': [LIT_IN_DEVELOPMENT],
  'examples/a2ui-cards': [LIT_IN_DEVELOPMENT],
  'examples/a2ui-stream': [LIT_IN_DEVELOPMENT],
```

`apps/docs/src/e2e/site.spec.ts`, the check of the development build:

```ts
    // Lit says that it is in development mode, on the page of the A2UI plugin, whose renderer brings it.
    expect(said.filter((line) => !/^(Angular |Lit is in dev mode\.)/.test(line))).toEqual([]);
```

## Alternatives considered

- Putting `dev-mode` into `globalThis.litIssuedWarnings` before Lit is loaded, in the example pages. It hides a notice from the reader of an example only to please a test, and depends on the order of the imports.
- Building with the production condition of Lit in development. That changes the build of every page.

## Meanwhile

The three tests fail with exactly this one finding. The other tests of the server suite pass.

## Outcome

Accepted and done, in both suites. The notice is right, comes from another library, and only a development build has it.
