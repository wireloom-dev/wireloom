# ADR-0010: Naming and API mapping conventions

Status: Awaiting owner for the product name (decision D1); the conventions are Accepted · Date: 2026-12-05

## Context

Names appear in three places with different constraints:

- **The DOM contract.** The upstream engine receives `lib` and builds class names from it. Upstream styles are written as `xy-flow__*` and renamed per library, and the upstream end-to-end suite selects elements as `.${FRAMEWORK}-flow__*`. Some names are not renamed: `.xyflow__viewport` and the `--xy-*` custom properties.
- **The Angular API.** The 2025 style guide drops type suffixes from file and class names and prefers `inject()` and `host` metadata.
- **The product.** "Angular" is a Google trademark and "React Flow" / "Svelte Flow" are xyflow's product names ([plan/OPEN-DECISIONS.md](../../plan/OPEN-DECISIONS.md#d1--names)).

## Decision

**Fixed, whatever the product is called**

- `lib: 'angular'`. CSS classes are `angular-flow__*`, exactly as upstream writes `react-flow__*`; `.xyflow__viewport` and `--xy-*` are kept as they are. This is what lets the upstream suite run unchanged.
- Data attributes follow upstream exactly (`data-id`, `data-handleid`, `data-nodeid`, `data-handlepos`): the upstream suite and application stylesheets read them. No library code does; parts are found through a typed registry ([ADR-0012](0012-three-layers.md), [ADR-0014](0014-input-pipeline-and-gestures.md)).
- Test ids on library elements use the class prefix (`data-testid="angular-flow__wrapper"`), as Svelte Flow does. React uses `rf__*`; the upstream suite depends on neither.

**Working names, centralised in `plan/manifest/project.mjs`**

- Product "Angular Flow", scope `@angular-flow/*`, root element `<angular-flow>`, selector prefix `af`.
- The public name is the owner's decision. A rename is one line in the manifest before WP-001 and a breaking change after it.

**API mapping from xyflow** ([public-api.md](../architecture/public-api.md#mapping-rules))

| xyflow | Here |
|---|---|
| Config prop `foo` | Input `[foo]`, same name |
| Callback `onFooBar(a, b)` | Output `(fooBar)` with one object payload |
| Callback that returns a value | Function input (`[isValidConnection]`, `[beforeDelete]`) |
| `nodes`, `edges`, `viewport` | `model()` |
| `onNodesChange`, `onEdgesChange` | `(nodeChanges)`, `(edgeChanges)` |
| `className` props | `…Class` |
| Component `<Foo>` | `<af-foo>` |
| Hook `useFoo()` | `injectFoo()` |
| Render prop or slot | `<ng-template afFoo>` or a component class |

No output shadows a native DOM event name, hence `(flowError)` rather than `(error)`.

**Code**

- Files are kebab-case without a type suffix (`node-wrapper.ts`), classes PascalCase without one (`NodeWrapper`).
- Public components use element selectors with the prefix (`af-handle`); internal structural components use attribute selectors on native elements so the DOM matches upstream.
- Inject functions are `inject<Thing>()`; providers are `provide<Thing>()`; tokens are `SCREAMING_SNAKE_CASE`; contracts are abstract classes named for what they are (`NodesState`), their defaults `Default<Name>`.
- Types keep upstream names where the concept is the same (`Node`, `Edge`, `Connection`, `Viewport`, `XYPosition`), so upstream documentation remains useful.

## Consequences

- Anyone who knows React Flow or Svelte Flow can predict the Angular name of almost anything, and the parity matrix can be checked name by name.
- The CSS prefix and the product name may differ after D1. That is deliberate and documented.
- `Node` shadows the DOM global of the same name in files that import it, as it does upstream; the lint configuration accounts for it.

## Alternatives considered

- **An `ngx-` prefix everywhere.** Conventional for community libraries, but it would break the class-name contract with the upstream suite if applied to CSS.
- **Angular-idiomatic renames of concepts** (for example "ports" for handles). Friendlier in isolation, and a permanent translation cost against upstream documentation and examples.
