import type { NodeGeometry, Rect } from '@wireloom/kernel';
import type { FlowRuntime } from '@wireloom/primitives';
import { neighboursOf } from './neighbours';

const rects: Record<string, Rect> = {
  above: { x: 0, y: -300, width: 100, height: 40 },
  beside: { x: 300, y: 0, width: 100, height: 40 },
  touching: { x: 105, y: 10, width: 100, height: 40 },
  diagonal: { x: 300, y: 300, width: 100, height: 40 },
  far: { x: 0, y: 5000, width: 100, height: 40 },
  unmeasured: { x: 0, y: 100, width: 0, height: 0 },
};

/** An index that knows nothing yet: as for nodes that were never measured, every answer has all of them. */
const runtime = {
  spatial: { nodesIn: () => [...Object.keys(rects), 'gone'] },
  nodes: {
    geometry: (id: string) => {
      const rect = rects[id];
      const { x, y, ...dimensions } = rect ?? { x: 0, y: 0 };
      return rect && ({ positionAbsolute: { x, y }, dimensions } as NodeGeometry);
    },
  },
} as unknown as FlowRuntime;

it('keeps the nodes in the area, whatever else the index answers', () => {
  const box = { x: 0, y: 0, width: 100, height: 40 };
  const none = () => false;
  expect(neighboursOf(runtime, box, 5, 400, none)).toEqual([rects['above'], rects['touching'], rects['beside']]);
  expect(neighboursOf(runtime, box, 5, 100, none)).toEqual([rects['touching']]);
  expect(neighboursOf(runtime, box, 5, 400, (id) => id !== 'above')).toEqual([rects['above']]);
});
