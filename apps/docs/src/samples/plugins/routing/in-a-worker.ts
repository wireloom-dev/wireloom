import { withEdgeRouting, workerRouter } from '@wireloom/routing';

export const routing = withEdgeRouting({
  routed: workerRouter(() => new Worker(new URL('./routing.worker', import.meta.url), { type: 'module' })),
});
