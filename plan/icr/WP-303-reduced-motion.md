# WP-303: respect prefers-reduced-motion

Status: done
Requested by: agent-303 on 2026-12-24
Blocks: US-313-04; gaps G9, G10

## Need

With `prefers-reduced-motion: reduce` the dashes of an animated edge and of an animated connection line run for ever
(WCAG 2.2.2, level A: motion that starts by itself, lasts more than five seconds and cannot be paused by what the
library offers), and a viewport transition with a `duration` is animated (2.3.3, level AAA). Upstream does both.

## Smallest change that would work

`packages/core/styles/style.css` and `base.css`, inside the first `@layer xyflow` block:

```css
  @media (prefers-reduced-motion: reduce) {
    .angular-flow__edge.animated path,
    .angular-flow__connection .animated {
      animation: none;
    }
  }
```

The dashes stay, so an animated edge is still told apart from another one.

For the viewport: where the primitives turn a `duration` into an animation, take 0 while
`matchMedia('(prefers-reduced-motion: reduce)')` matches (in the browser only). That is a change of behaviour against
parity and wants a decision of its own; it is not tried here.

## Alternatives considered

Leave it to applications: each would have to repeat the rule, and cannot reach a transition a control starts.

## Meanwhile

`e2e/a11y/known-findings.ts` (`MOTION`) lists both. With the CSS applied `motion.spec.ts` fails for "gone", and the
first entry has to be removed.

## Outcome

The stylesheet part is accepted 2026-12-24, in all three stylesheets. The viewport transition is for WP-313.

Done with WP-313: a transition of the viewport is over at once.
