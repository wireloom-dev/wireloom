// The live examples of the guides: components of the examples application, imported from its sources. A
// guide names one with `::example <name>`.
//
// Not listed: pages with content in a toolbar, an edge label or a viewport portal (the lasso, the edge
// renderer, the toolbars, the resizer with a fixed extent). They do not hydrate yet
// (plan/icr/WP-301-projected-content.md).
import type { Type } from '@angular/core';

type Loader = () => Promise<{ default: Type<unknown> }>;

export const EXAMPLES: Record<string, Loader | undefined> = {
  a11y: () => import('../../../examples/src/app/examples/interaction/a11y/a11y'),
  basic: () => import('../../../examples/src/app/examples/basics/basic/basic'),
  'color-mode': () => import('../../../examples/src/app/examples/parity/color-mode/color-mode'),
  'confirm-delete': () => import('../../../examples/src/app/examples/interaction/confirm-delete/confirm-delete'),
  'controlled-uncontrolled': () =>
    import('../../../examples/src/app/examples/basics/controlled-uncontrolled/controlled-uncontrolled'),
  'custom-connection-line': () =>
    import('../../../examples/src/app/examples/edges/custom-connection-line/custom-connection-line'),
  'custom-node': () => import('../../../examples/src/app/examples/nodes/custom-node/custom-node'),
  'declarative-basic': () =>
    import('../../../examples/src/app/examples/declarative/declarative-basic/declarative-basic'),
  'keys-and-commands': () =>
    import('../../../examples/src/app/examples/interaction/keys-and-commands/keys-and-commands'),
  overview: () => import('../../../examples/src/app/examples/basics/overview/overview'),
  provider: () => import('../../../examples/src/app/examples/basics/provider/provider'),
};
