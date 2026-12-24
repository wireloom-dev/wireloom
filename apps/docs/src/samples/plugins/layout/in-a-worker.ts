import { workerEngine } from '@wireloom/layout';

export const engine = workerEngine(() => new Worker(new URL('./layout.worker', import.meta.url), { type: 'module' }));
