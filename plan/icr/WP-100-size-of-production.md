# WP-100: measure the size of a production build

Status: done
Requested by: agent-100 on 2026-12-23
Blocks: the automatic half of "diagnostics and the debug log add zero bytes to a production bundle (checked by the size budget)". WP-100 shows it by hand in its report.

## Need

`tools/build/size.mjs` bundles without a value for `ngDevMode`, so code that every application build drops is counted against the budget, and nothing notices when such code stops being dropped.

## Smallest change that would work

In `tools/build/size.mjs`, the options of `build`:

```js
    // What the Angular CLI sets in a production build. Code behind it must cost nothing.
    define: { ngDevMode: 'false' },
```

and after the bytes are known:

```js
  // Texts that exist only behind `ngDevMode`.
  const text = result.outputFiles[0].text;
  for (const marker of ['[Wireloom]']) {
    if (!text.includes(marker)) continue;
    console.error(`size: ${entry.id} ships development code: "${marker}".`);
    failed = true;
  }
```

`[Wireloom]` is the prefix of everything `FlowDiagnostics` prints.

## Alternatives considered

Do nothing: the budget still holds, but the claim is not checked.

## Meanwhile

Nothing waits.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `tools/build/size.mjs`.
