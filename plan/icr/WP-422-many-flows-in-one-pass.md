# WP-422: twenty flows created in one pass end in NG0103

Status: done
Requested by: agent-422 on 2026-12-25
Blocks: nothing, the test of WP-422 adds its flows one after the other

## Need

A page that creates 20 flows at once throws `NG0103: Infinite change detection while refreshing application views` in a test. 8 flows do not. It is the same with SVG, the canvas and WebGL, so it is not the edge layer. The size of every node was known at once there, from `provideWireloomTesting({ nodeSize, containerSize })`; I have not seen it with a browser that measures, and have not looked for it there.

Angular gives up after ten rounds of rendering. I suppose that each flow starts in more than one round and that some of them wait for each other; I have not found out where.

## Smallest change that would work

Not known. The page to see it with, in a browser spec:

```ts
@Component({
  selector: 'app-many',
  imports: [Wireloom],
  template: `@for (flow of flows; track flow) {
    <div style="position: absolute; width: 600px; height: 400px"><wire-loom [nodes]="nodes" [edges]="edges" /></div>
  }`,
  encapsulation: ViewEncapsulation.None,
})
class Many {
  readonly flows = Array.from({ length: 20 }, (_, index) => index);
  readonly nodes = [node('a', 20, 20), node('b', 400, 20)];
  readonly edges = [{ id: 'ab', source: 'a', target: 'b' }];
}
```

with `provideWireloomTesting({ nodeSize, containerSize: { width: 600, height: 400 } })`, `createComponent(Many)` and `await fixture.whenStable()`.

## Alternatives considered

Do nothing: a page of documentation with many small flows could meet it.

## Meanwhile

Nothing waits for it.

## Outcome

A fault of the library and not of the edge layer. It belongs to the last part of WP-310.

Done there. Every flow writes the measured sizes of its nodes back into its array, all of them in the same render, and `WriteBack` needs a round of the render for each array (ADR-0031). So 20 flows need more than the ten rounds Angular allows. In a production build Angular says nothing and leaves the rest for later. Now one render writes four arrays back and the others follow in renders of their own, before the browser paints. The sizes were known at once in the test above; with a browser that measures it was the same. See `packages/core/src/lib/flow/many-flows.browser.spec.ts`, with up to 100 flows.
