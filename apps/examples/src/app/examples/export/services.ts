import type { Edge, Node, NodeHandle } from '@wireloom/core';
import type { Service } from './service-node';

/** The size and the handles are known, so a server can draw the edges too. */
const width = 200;
const height = 84;
const handles: NodeHandle[] = [
  { type: 'target', position: 'left', x: -3, y: height / 2 - 3, width: 6, height: 6 },
  { type: 'source', position: 'right', x: width - 3, y: height / 2 - 3, width: 6, height: 6 },
];

const service = (id: string, x: number, y: number, name: string, more: Partial<Service> = {}): Node<Service> => ({
  id,
  type: 'service',
  position: { x, y },
  ...{ width, height, handles },
  data: { name, kind: 'app', running: true, ...more },
});

/** Some services and what they use. */
export const services = (): Node<Service>[] => [
  service('shop', 40, 120, 'Shop'),
  service('orders', 340, 60, 'Orders & invoices'),
  service('search', 340, 220, 'Search', { running: false }),
  service('database', 660, 120, 'Database', { kind: 'store' }),
  service('archive', 1700, 620, 'Archive', { kind: 'store' }),
];

/** What uses what. */
export const uses = (): Edge[] => [
  { id: 'shop-orders', source: 'shop', target: 'orders', label: 'places', markerEnd: { type: 'arrowclosed' } },
  { id: 'shop-search', source: 'shop', target: 'search', type: 'smoothstep', markerEnd: 'app-diamond' },
  { id: 'orders-database', source: 'orders', target: 'database', style: { stroke: '#c2410c', strokeWidth: '2' } },
  { id: 'search-database', source: 'search', target: 'database', type: 'step', style: { strokeDasharray: '6 3' } },
  { id: 'database-archive', source: 'database', target: 'archive', type: 'straight', label: 'every night' },
];
