import { orthogonalRouter, withEdgeRouting } from '@wireloom/routing';

export const routing = withEdgeRouting(
  { routed: orthogonalRouter({ clearance: 12 }), wide: orthogonalRouter({ clearance: 40 }) },
  { gap: 6, bridge: 4, avoid: (node) => node.type !== 'note' },
);
