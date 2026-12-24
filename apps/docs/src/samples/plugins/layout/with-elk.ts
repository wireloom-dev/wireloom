import { elkEngine } from '@wireloom/layout/elk';
import ELK from 'elkjs/lib/elk-api';

export const engine = elkEngine({
  elk: () => new ELK({ workerFactory: () => new Worker(new URL('./elk.worker', import.meta.url), { type: 'module' }) }),
});
