# Testing

Test your editor with Angular's `TestBed`. The testing entry point gives you harnesses, a driver for drags and keys, and a clock you step by hand. No real pointer and no layout engine is needed.

- `provideWireloomTesting()` sets the sizes that jsdom cannot measure, and the manual clock.
- `FlowHarness.find(fixture)` is the flow of a fixture.
- A node: `flow.node('a').drag({ x, y })`, `click()`, `delete()`, `position()`, `isSelected()`.
- The flow: `connect()`, `marquee()`, `press('Mod+a')`, `pan()`, `zoom()`, `nodeIds()`, `edgeIds()`.
- `await flow.settle()` after your own changes; `await flow.advance(ms)` moves the clock, for transitions and auto-pan.

The sample tests the editor of [Getting started](/guides/getting-started).

::sample editor-test.ts

The headless layer has the same tools in `@wireloom/primitives/testing`. For agent tools see [Agents](/guides/agents).
