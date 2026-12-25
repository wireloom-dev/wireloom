# WP-311: a click on the minimap from before the hydration is lost

Status: done
Requested by: agent-311 on 2026-12-24
Blocks: US-311-02 (event replay) for the minimap

## Need

Angular repeats a click from before the hydration at the root of the flow, and the flow finds the minimap it was on.
`MiniMap.owns()` then calls `event.composedPath()`, which Angular lets throw for a repeated event ("`composedPath` called
during event replay"). So `minimapClick` and `nodeClick` tell nothing, and the console has an error. WP-311 was asked to change only the id here.

## Smallest change that would work

`packages/core/minimap/minimap.ts`:

```ts
private owns(event: Event): boolean {
  // Angular repeats a click from before the hydration after the browser is done with it. Such an event has no path,
  // and to ask for one is an error.
  const path = event.eventPhase === 101 ? [] : event.composedPath();
  if (path.length > 0) return path.includes(this.host);
  // One that was made by a test has no target either, and is on every minimap.
  return !event.target || this.host.contains(event.target as Element);
}
```

And in `e2e/ssr/replay.spec.ts`, where the page `/components` says already which minimap was clicked:

```ts
for (const [at, which] of ['first', 'second'].entries()) {
  test(`/components: a click on the ${which} minimap is replayed for that one`, async ({ page }) => {
    await clickEarly(page, '/components', page.locator('.angular-flow__minimap').nth(at));
    await expect(page.locator('output')).toHaveText(`heard: ${which}`);
  });
}
```

Tried and reverted by WP-311: both tests pass, and `core-minimap` grows by 30 B with gzip (5,089 to 5,119 B).

Not solved by this: a minimap in a `@defer (hydrate on interaction)` of its own, in a flow that is live. The flow hears
the click before there is a minimap, so the click only hydrates it. For that the minimap needs a listener of Angular,
which must not tell a click twice when the whole flow was deferred. Not tried; is it wanted?

## Alternatives considered

- Give the event its path in `DefaultInputPipeline.replay()`: Angular defines the property so that it cannot be defined again.
- Hand `TargetEvent.target` on: two minimaps have the same description there.

## Meanwhile

The minimap hydrates, also incrementally, and then pans, zooms and tells clicks. Only the click from before the hydration of the page is lost.

## Outcome

Done, with both tests. The click that hydrates a minimap in a block of its own stays without an effect, and the guide says so.
