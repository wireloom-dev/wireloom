# ADR-0020: Portals are a flow-scoped, append-only registry of templates

Status: Accepted by WP-001 · Date: 2026-12-23 · Proposed by WP-011, confirms and completes [ADR-0005](0005-portals.md)

## As accepted

The decision below stands. The names and points in this section replace the text where they differ; the exact types are the ones in the packages and in `api/*.api.md`.

- The contract is frozen as written. `add` returns the type `Unregister`.
- The `root` outlet of the kit is a `div` with `display: contents` beside the viewport, so its content is neither transformed nor clipped by a layer.

## Context

Edge labels, toolbars and viewport content render in a layer other than the one that declares them, must be in the server HTML, and must hydrate. The prototype in `spikes/011-portals-ssr` was run on Angular 22.3.4 with full hydration, event replay, incremental hydration around the flow and a flow below an `ngSkipHydration` host.

Measured and read facts that shape the contract:

- A `TemplateRef` stamped with `ngTemplateOutlet` in another component hydrates with no error and with every element kept.
- Hydration matches the views of a container **in order**: only the first unclaimed server view is compared, and on a mismatch all remaining ones are discarded (`hasMatchingDehydratedView` in `@angular/core`). Nothing is matched by identity.
- A mismatch is silent. No NG05xx error is raised: elements are rebuilt, or an element is taken over by another entry of the same template and shows its content.
- Views of `@if`, `@for` and `@defer` run after the template that contains them, so a `*wlPortal` inside a block registers after the static ones of the same view.

## Decision

### Contract for WP-001

```ts
export type PortalTarget = 'viewport-back' | 'viewport-front' | 'edge-labels' | 'root';

export interface PortalEntry {
  readonly template: TemplateRef<unknown>;
  /** The injector of the place that declares the template. */
  readonly injector: Injector;
}

/** One per flow, provided by the flow root. */
export abstract class PortalRegistry {
  /** The entries of a target, oldest registration first. */
  abstract entries(target: PortalTarget): Signal<readonly PortalEntry[]>;
  /** Appends an entry and returns the function that removes it. */
  abstract add(target: PortalTarget, entry: PortalEntry): () => void;
}
```

- `*wlPortal="target"` injects `TemplateRef` and `Injector`, adds its entry in `ngOnChanges` (its first run is in the first update pass of the declaring view), removes it on destroy, and on a change of target removes and appends again.
- One outlet per target, on the layer element itself (`div[wlPortalOutlet]`), renders `@for (entry of entries(); track entry)` with `ngTemplateOutlet` and `injector: entry.injector`. The outlet is library-internal.
- A layer is a `div`. Portal content is HTML: a component with an SVG host declares it as a direct `<ng-template wlPortal="...">` of its template, never inside an `svg:` element, where the parser would make its children SVG elements.

### Registration timing rule

**Entries are appended when the declaring view is first updated, are never sorted, moved or re-appended afterwards, and what a flow declares up to hydration must be a function of state that is the same on the server and in the browser.** Then both sides create the same views in the same order. It follows that:

1. Nothing the registry does may depend on time, measurement or the platform. Content that only the browser shows is declared after the first render (`afterNextRender`), which appends it at the end.
2. Stacking inside a layer is CSS (`z-index`), never the order of entries.
3. No `@defer` with a `hydrate` trigger may sit between the flow root and a `*wlPortal`. Around the whole flow it is fine.

### Behaviour

| Case | Behaviour |
| --- | --- |
| Ordering | Registration order, which is view refresh order: static portals of a view, then those in its control-flow blocks, then child views. It is not node or edge order, and a re-ordered or re-rendered declarer does not change it (a re-created one goes to the end). |
| Declared after the outlet rendered | Appended. Within a server render it is still in the HTML; the outlet refreshes again in the same pass. Elements already there are untouched. |
| Destruction | The declarer removes its entry; only its elements are removed. |
| Target change | New elements in the new layer. No node is moved. |
| 1k edge labels | Linear: one array copy per outlet refresh. See the WP-011 report for timings. |

## Consequences

- Server rendering, full and incremental hydration and event replay work with no DOM movement, and `injectNodeContext()` and `injectEdgeContext()` resolve inside portal content.
- A hydrate trigger inside a custom node or edge around a portal is unsupported: the content disappears when the application becomes stable. It comes back when the block hydrates only if it has no projected content; otherwise the block does not hydrate (NG0502). The block goes inside the content of the portal instead, which `e2e/ssr/parts.spec.ts` checks for both toolbars. Entries after it may be rebuilt. Its position in the server HTML also differed between the server's first request and later ones (observed; most likely because the block's dependencies are loaded by the first). WP-121 documents this; WP-301 should cover it in the SSR fixture.
- `ngSkipHydration` hosts re-create portal elements like the rest of their DOM. There is no error and no duplicate.
- A breach of the timing rule raises no error, so tests of portal features assert element identity across hydration, not only an empty console.

## Alternatives considered

- **Move DOM nodes.** Breaks hydration and server HTML (ADR-0005).
- **Sort entries by element id or `zIndex`.** The order would change after the first render, which moves DOM nodes, and ids do not help hydration: it matches by position.
- **One `ViewContainerRef` per layer, creating every template directly.** Prototyped: no more robust, because a mismatch at the head discards all following server views of the container, and it needs its own bookkeeping in place of `@for`.
- **One outlet sub-container per node and edge, ordered by state.** Would confine a mismatch to its owner, but adds anchors for every element of the flow to serve a case the rule excludes.
