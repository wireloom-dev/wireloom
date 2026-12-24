# Writing a gesture

The flow has one set of pointer, wheel and key listeners. Everything a pointer does is a gesture that asks to take a press. Do not add your own `pointerdown` listeners to elements of the flow.

## The interface

A [`FlowGesture`](/reference/primitives#FlowGesture) has a `name`, a `priority` and any of:

| Method | Called | Return |
|---|---|---|
| `recognize(sample, context)` | on a press | a claim, or `null` to leave it |
| `wheel(sample, context)` | on a wheel turn | `true` if taken |
| `doubleClick(event, context)` | on a double click | `true` if taken |

A claim can wait for a `threshold`, a distance or a duration. Its `start()` returns a session with `move`, `end` and `cancel`. `cancel` must undo what the session did.

`sample.target.part.kind` says what was hit, and `sample.flow` is the point in flow coordinates.

## Priority

The higher priority is asked first. `gesturePriorities` holds the values of the built-in gestures; place yours relative to them.

## Register

`provideFlowGesture(MyGesture)` in the providers of a component, or `withGestures(MyGesture)` in `provideWireloom()`. A gesture with the name of a built-in one replaces it, and `withGestures({ remove: 'marquee' })` removes one.

::sample double-click-add.ts

A gesture with a session, a lasso that selects what it goes around. Its source is in `apps/examples/src/app/examples/interaction/lasso`:

::example lasso
