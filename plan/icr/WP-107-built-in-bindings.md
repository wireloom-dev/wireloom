# WP-107: built-in bindings with a condition or an input, and the names of the activation keys

Status: done
Requested by: agent-107 on 2026-12-23
Blocks: nothing in WP-107. WP-150 needs point 1 for the arrow keys, Enter, Space and Escape; WP-103 and WP-140 have stories that point 2 answers.

## Need

1. **A feature of the library cannot register a binding that has `when` or `inputFor` and that an application can replace.** `FLOW_KEY_BINDINGS` holds `KeyBindings`, a map from a chord to a command. The full `KeyBinding` can be given to `Keymap.bind()` only, and what is bound there is the nearest, so it wins over `withKeymap()`. The arrow keys need both fields (`selection.move` takes a step, and only a focused node has them), and `withKeymap({ ArrowUp: null })` has to switch them off.
2. **Nothing says how `withKeymap()` binds an activation key**, although US-103 and US-140 ask for it ("rebinding the keys with `withKeymap()` changes the behaviour without touching the gestures"). The keymap takes the names of `ActivationKey` where a command id stands: `withKeymap({ s: 'selection', Shift: null })`. They have no dot, so no command has such an id. `Keymap.bindings` lists the activation keys in the same way. The types already allow it; the documentation does not mention it.

## Smallest change that would work

`packages/primitives/src/lib/tokens/extension-points.ts`:

```diff
-/** Key bindings, from `withKeymap()`. A nearer level wins chord by chord. */
-export const FLOW_KEY_BINDINGS: ExtensionToken<KeyBindings> = extensionPoint('key bindings');
+/** Key bindings, from `withKeymap()` and, in full, from the features of the library. A nearer level wins chord by chord. */
+export const FLOW_KEY_BINDINGS: ExtensionToken<KeyBindings | readonly KeyBinding[]> = extensionPoint('key bindings');
```

`packages/primitives/src/lib/types/commands.ts`:

```diff
 /**
  * Key bindings: a key chord and the id of the command it runs, or `null` to remove a binding.
  * `Mod` is the command key on macOS and the control key elsewhere.
+ *
+ * Instead of a command, a chord can be bound to an activation key by its name: `{ s: 'selection', Shift: null }`
+ * draws a selection rectangle while `s` is held.
  */
```

The keymap already reads both shapes (`keyboard/binding-levels.ts`, with a test). With the new type its own `Registered` can go.

## Alternatives considered

- `bind()` weaker than `withKeymap()`: a component that binds a chord while it lives would lose against a default of the application.
- A second token for the bindings of the library: one more name for the same thing.
- Do nothing: WP-150 can use `bind()`, and nobody can rebind the arrow keys.

## Meanwhile

Nothing waits in WP-107.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/tokens/extension-points.ts`.
