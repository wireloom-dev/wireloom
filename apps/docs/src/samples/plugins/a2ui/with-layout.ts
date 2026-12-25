import { dagreEngine } from '@wireloom/layout/dagre';
import { flowCatalog } from '@wireloom/plugins/a2ui';

export const catalog = flowCatalog({ layout: dagreEngine() });
