// What a scripted agent answers with.
import { CATALOG_ID } from './flow-catalog';

export const SURFACE_ID = 'plan';

export const MESSAGES = [
  {
    version: '1.0',
    createSurface: {
      surfaceId: SURFACE_ID,
      catalogId: CATALOG_ID,
      components: [
        {
          id: 'root',
          component: 'Flow',
          nodes: { '@path': '/nodes' },
          edges: { '@path': '/edges' },
          selected: { '@path': '/selected' },
          onSelect: { event: { name: 'nodeSelected', context: { nodeId: { '@path': '/selected' } } } },
          children: ['note'],
        },
        { id: 'note', component: 'Text', text: 'Catalog content in a node' },
      ],
      dataModel: {
        selected: '',
        nodes: [
          { id: 'plan', label: 'Plan', x: 20, y: 20 },
          { id: 'ship', label: 'Ship', x: 200, y: 100, slot: 'note' },
        ],
        edges: [{ source: 'plan', target: 'ship' }],
      },
    },
  },
];
