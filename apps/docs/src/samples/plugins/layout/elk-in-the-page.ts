import { elkEngine } from '@wireloom/layout/elk';
import ELK from 'elkjs/lib/elk.bundled.js';

export const engine = elkEngine({ elk: () => new ELK() });
