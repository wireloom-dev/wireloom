// The name `pnpm examples:generate` calls.
import { fileURLToPath } from 'node:url';
import { writeExampleList } from '../../apps/docs/tools/examples.mjs';
import './generate-routes.mjs';

writeExampleList(fileURLToPath(new URL('../..', import.meta.url)));
