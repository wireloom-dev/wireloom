# WP-202: a way to run axe in a component test

Status: declined
Requested by: agent-202 on 2026-12-23
Blocks: the permanent test of "axe reports no violation" (US-202-03)

## Need

The brief asks for no axe violation. The repository has `@axe-core/playwright`, which needs a Playwright page, and
`e2e/a11y`, which has no spec and is not a path of this work package. A spec of an entry point cannot import
`axe-core`: it is only a dependency of a dependency.

## Smallest change that would work

`package.json`, `devDependencies`: `"axe-core": "4.14.1"` (the version already in the lockfile), and in
`packages/core/controls/controls.browser.spec.ts`:

```ts
import axe from 'axe-core';

it.each(['vertical', 'horizontal'])('has no axe violation: %s', async (orientation) => {
  const { component, element, fixture } = await render(Page);
  component.orientation.set(orientation); // a signal on the page, bound to [orientation]
  await fixture.whenStable();
  expect((await axe.run(element('wl-controls'))).violations).toEqual([]);
});
```

## Alternatives considered

A spec in `e2e/a11y` against a page of the examples application (WP-303). Importing from `node_modules/.pnpm`, which
depends on how pnpm lays out its store.

## Meanwhile

axe 4.14.1 was run once by hand from the pnpm store on the panel in both orientations, with two added buttons and a
disabled zoom button: no violation. That spec is not in the repository.

## Outcome

Declined 2026-12-23: WP-303 scans with `@axe-core/playwright`, which is there already, and its brief now names the controls in both orientations.
