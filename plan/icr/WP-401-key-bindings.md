# WP-401: a function that provides keys an application can rebind

Status: done
Requested by: agent-401 on 2026-12-24
Blocks: nothing, nice to have

## Need

A plugin directive that brings keys must provide them at the level of the library, or `withKeymap()` does not win over them. Today that takes two providers for `FLOW_KEY_BINDINGS`, one of which only links to the outer injector (`packages/plugins/history/history-keys.ts`). Clipboard, grouping and others will copy it, and who forgets the link loses the keys of the application without a word.

## Smallest change that would work

In `@wireloom/primitives`:

```ts
/** Keys of a plugin. `withKeymap()` wins over them. */
export function provideFlowKeys(bindings: readonly KeyBinding[]): Provider[] {
  return [
    {
      provide: FLOW_KEY_BINDINGS,
      multi: true,
      useFactory: () => ({ outer: inject(FLOW_KEY_BINDINGS, { skipSelf: true, optional: true }) }),
    },
    { provide: FLOW_KEY_BINDINGS, multi: true, useValue: { value: bindings, builtIn: true } },
  ];
}
```

## Alternatives considered

Do nothing: each plugin with keys carries these lines.

## Meanwhile

The history plugin writes the providers itself, with public API.

## Outcome

Accepted 2026-12-24. `provideFlowKeys(bindings)` stands beside `withKeymap()` in `packages/primitives/src/lib/config/features.ts`, with a test that `withKeymap()` wins over it from the application, a route and a component. The history plugin and `writing-a-plugin.md` use it.

Done, checked in the review of WP-310: see `api/primitives.api.md`.
