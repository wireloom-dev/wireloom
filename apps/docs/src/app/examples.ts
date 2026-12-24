// The live examples of the guides: components of the examples application, imported from its sources. A
// guide names one with `::example <name>`.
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
  'edge-renderer': () => import('../../../examples/src/app/examples/edges/edge-renderer/edge-renderer'),
  'edge-toolbar': () => import('../../../examples/src/app/examples/edges/edge-toolbar/edge-toolbar'),
  'keys-and-commands': () =>
    import('../../../examples/src/app/examples/interaction/keys-and-commands/keys-and-commands'),
  lasso: () => import('../../../examples/src/app/examples/interaction/lasso/lasso'),
  'node-resizer': () => import('../../../examples/src/app/examples/nodes/node-resizer/node-resizer'),
  'node-toolbar': () => import('../../../examples/src/app/examples/nodes/node-toolbar/node-toolbar'),
  overview: () => import('../../../examples/src/app/examples/basics/overview/overview'),
  provider: () => import('../../../examples/src/app/examples/basics/provider/provider'),
};
