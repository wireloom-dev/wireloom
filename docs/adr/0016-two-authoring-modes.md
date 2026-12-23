# ADR-0016: Two authoring modes on one runtime: data-driven and declarative

Status: Accepted · Date: 2026-12-23

## Context

xyflow is data-driven in all three frameworks: the application passes arrays of node and edge objects and a map from type name to component, and the library renders them. That suits React, where a list of plain objects is the natural unit, and it is what people migrating from React Flow expect.

Angular applications are usually written the other way round. The template is the source of structure: a `@for` over the application's own signals, the application's own components in the loop, behaviour added with directives, two-way bindings to the application's own state. Many Angular developers want a canvas they can put *their* components on, not a renderer of a node array. The existing Angular libraries split along this line ([prior art](../research/prior-art.md)): the most used one is directive-first with application-owned state, the one closest to xyflow is array-driven, and the survey found none that offers both on one runtime.

## Decision

Both, on the same runtime, differing only in where entities come from ([ADR-0013](0013-entity-signal-store.md)).

**Data-driven: the compatible component** (`@angular-flow/core`). The xyflow API, name for name.

```html
<angular-flow [(nodes)]="nodes" [(edges)]="edges" fitView>
  <ng-template afNodeType="task" let-node>{{ node.data.title }}</ng-template>
</angular-flow>
```

**Declarative: the primitives** (`@angular-flow/primitives`). The application owns the markup, the loop and the state.

```html
<div afFlow [(viewport)]="viewport" class="board">
  <div afPane></div>
  <div afViewport>
    <svg afEdgeLayer>
      @for (link of links(); track link.id) {
        <svg:g afEdge [id]="link.id" [source]="link.from" [target]="link.to" #edge="afEdge">
          <svg:path [attr.d]="edge.path()" class="link" />
        </svg:g>
      }
    </svg>
    @for (task of tasks(); track task.id) {
      <app-task-card afNode [id]="task.id" [(position)]="task.position" [(selected)]="task.selected" [task]="task" />
    }
  </div>
</div>
```

Rules that keep the two from becoming two libraries:

1. **One runtime.** Stores, transactions, gestures, commands, measurement, the spatial index, the composition API and every plugin are the same in both modes. A plugin written against the primitives works in the compatible component and the reverse.
2. **The compatible component is built from the primitives**, through their public API ([ADR-0012](0012-three-layers.md)). Its node wrapper is an element with the `afNode` directive; its handle is `afHandle` with the xyflow class names.
3. **An entity has one source.** In data-driven mode the array is the source and directives bind to an entity by id. In declarative mode the directive's inputs are the source, and the flow applies a change by setting that directive's model (`position`, `selected`, `width`, `height`), which is an ordinary two-way binding for the application. Mixing is allowed per entity, never for the same id; a duplicate id is reported as an error.
4. **Everything composes with Angular's own tools.** Every primitive is a standalone directive usable in `hostDirectives`, so `<app-task-card>` can *be* a node. Behaviour is configured through dependency injection at any level. Content is projected, not passed as render props.
5. **Server rendering is identical.** Both modes compute geometry from the same signals.

Declarative mode ships in 1.0 as public, documented API, with its own examples and tests (WP-190). It is not a by-product.

**Who creates and removes an entity.** A declared entity exists exactly as long as its directive, and the library never creates or destroys a directive. So in the declarative mode a completed connection emits `(connect)` and the application adds the edge to whatever its template iterates; a delete request runs the `beforeDelete` guard, emits the delete outputs with the declared entities, and the application removes them. An edge is added automatically only into an array source whose state mode lets the flow write ([ADR-0006](0006-state-modes.md)). A handle declared with `afHandle` and a `position` is placed at the middle of that side of the node until it is measured, so a declared node with an explicit size has edge paths in the server HTML.

## Consequences

- Teams migrating from React Flow port data and handlers almost mechanically; teams with an existing Angular design system place their components on a canvas without adopting a node array.
- The primitives must be complete and stable, because applications depend on them directly. Their API goldens are part of the 1.0 surface.
- Documentation has to explain two ways in, and when to choose which. The rule of thumb: data from a server or a store that is already a graph, choose data-driven; an editor that is part of an application with its own components and forms, choose declarative.
- In declarative mode some xyflow options have no meaning (`nodeTypes`, `onlyRenderVisibleElements`), because the application decides what is rendered. The public API document lists them.

## Alternatives considered

- **Data-driven only** (xyflow parity and nothing else). Smallest surface. Leaves the Angular-native use case to competitors and makes "flexible for Angular" mean "templates inside our renderer".
- **Declarative only.** Idiomatic, but no drop-in path from React Flow, and the upstream suite could not referee it.
- **Two separate implementations.** Every feature and bug fix twice.
