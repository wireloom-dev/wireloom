# Testing

Test your editor with Angular's `TestBed`. The testing entry point gives you harnesses, a driver for drags and keys, and a clock you step by hand. No real pointer and no layout engine is needed.

- `provideWireloomTesting()` sets the sizes that jsdom cannot measure, and the manual clock.
- `FlowHarness.find(fixture)` is the flow of a fixture.
- A node: `flow.node('a').drag({ x, y })`, `click()`, `delete()`, `position()`, `isSelected()`.
- The flow: `connect()`, `marquee()`, `press('Mod+a')`, `pan()`, `zoom()`, `nodeIds()`, `edgeIds()`.
- `await flow.settle()` after your own changes; `await flow.advance(ms)` moves the clock, for auto-pan, long presses and the animation plugin.
- Ids of new edges count up (`test-edge-1`), and transitions of the viewport jump. `animate: true` lets them take their time.
- Sizes come from the options `nodeSize`, `containerSize` and `handlePosition`, not from your CSS.
- With several flows in a fixture, give each an `id` and name it: `FlowHarness.find(fixture, 'orders')`.
- A plugin needs nothing extra: the component under test brings it, and you press its keys or run its commands.
- `flow.driver` sends single pointer, wheel and key samples, for gestures of your own.

The sample tests the editor of [Getting started](/guides/getting-started).

::sample editor-test.ts

The harnesses also run in a real browser, for example in Vitest browser mode, with the same sizes from the provider. To test what depends on your layout or styles, drive the page with a real pointer, with Playwright for example.

The headless layer has the same tools in `@wireloom/primitives/testing`. For agent tools see [Agents](/guides/agents).
