# WP-412: a way for a plugin to register a node type

Status: done
Requested by: agent-412 on 2026-12-24
Blocks: nothing, nice to have. Without it the application writes one input for the freehand strokes.

## Need
`wlFreehand` stores a stroke as a node of the type `freehand`. A directive cannot give the flow the component for it:
`NodeTypeRegistry` of the kit is internal, and `<ng-template wlNodeType>` inside a component of a plugin registers
after the nodes of the first render, which warns about an unknown type and draws the default node first. So the
application has to pass `[nodeTypes]="freehandNodeTypes"`, and forgets it easily. Any plugin with a node type of its
own has the same (`shapes`, `ports`, `grouping`).

## Smallest change that would work
In the kit, `provideNodeTypes(types: NodeTypes): Provider[]`, read by `NodeTypeRegistry` behind the templates and the
input, so an application can still replace a type:

```ts
// packages/core/src/lib/types/type-registry.ts
export const NODE_TYPES = new InjectionToken<NodeTypes>('wireloom node types');
export function provideNodeTypes(types: NodeTypes): Provider[] {
  return [{ provide: NODE_TYPES, useValue: types, multi: true }];
}
// NodeTypeRegistry
private readonly provided: NodeTypes = Object.assign({}, ...(inject(NODE_TYPES, { optional: true }) ?? []));
// resolve(): template, then input, then this.provided
```

`multi` providers of an element hide those of the injectors above, so the real change should use `provideExtension` of
the primitives, as `withEdgePaths()` does. `wlFreehand` then has `providers: [provideNodeTypes(freehandNodeTypes)]` and
`wl-flow-provider[wlFreehand]` in its selector, as it has already.

## Alternatives considered
- A component inside the flow with `<ng-template wlNodeType>`: too late for the first render, see above.
- Do nothing: one input in each application. The guide says so.

## Meanwhile
The plugin exports `FreehandNode` and `freehandNodeTypes`. Nothing waits.

## Outcome

Accepted, through `provideExtension` as the request says. WP-310 applies it, because another branch is changing the same files of the kit and the size of an application is close to its limit. Until then the application passes `[nodeTypes]`.

Done 2026-12-24 in WP-310 as proposed. `provideExtension()` of the primitives is public for it. `shapes` has no directive that could bring its types, so its map stays an input.
