import { withEdgeRouting } from '@wireloom/routing';
import { workerRouter } from '@wireloom/routing/worker';

export const routing = withEdgeRouting({
  routed: workerRouter(() => new Worker(new URL('./routing.worker', import.meta.url), { type: 'module' })),
});
