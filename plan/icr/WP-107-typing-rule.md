# WP-107: one rule for "the user is typing", for every flow and without one

Status: done
Requested by: agent-107 on 2026-12-23
Blocks: US-107-05 "keys pressed inside a `wlNoKey` boundary run no command" for a second flow on the page

## Need

1. **`wlNoKey` is known to its own flow only.** The directive registers in the `ElementRegistry` of the flow around it. With the default key scope every flow of the page hears the key, and the others do not see the boundary: Backspace in a `wlNoKey` area of flow A deletes the selection of flow B. The class `nokey`, inputs and editable elements are seen by every flow, because `isTyping()` reads them from the path. Read in the source, not run.
2. **`injectKeyPress()` needs `isTyping()`**, which is in `input/element-registry.ts`. A feature must not import another one, so `keyboard/is-typing.ts` repeats the rule with two suppressions of `wl/no-dom-behaviour`.

## Smallest change that would work

- Move `isTyping()` and `takesText()` from `input/element-registry.ts` to `utils/is-typing.ts`, and add that file to the exception for `wl/no-dom-behaviour` in `tools/lint/config.mjs`. Delete `keyboard/is-typing.ts` and import the shared one in `keyboard/inject-key-press.ts`.
- In the same file keep the elements of enabled `nokey` boundaries for the whole page, and let `isTyping()` look at them:

```ts
/** The areas of every flow that keep their keys, with whether they do now. */
export const keyBoundaries = new WeakMap<EventTarget, () => boolean>();
```

  `DefaultElementRegistry.registerBoundary()` adds an entry for the kind `nokey` and takes it away again.

## Alternatives considered

- `wlNoKey` writes the class `nokey` on its host: only the kit writes classes, and the option `noKeyClass` can name another one.
- Do nothing: two flows and `wlNoKey` need `keyScope="element"`.

## Meanwhile

The copy, and the gap in point 1.

## Outcome

Accepted 2026-12-23. `utils/is-typing.ts` has `isTyping()`, `takesText()` and `addKeyBoundary()`, which `registerBoundary()` calls for `nokey`, so every flow of the page sees the area. A test with two flows is in `element-registry.spec.ts`.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/utils/is-typing.ts`.
