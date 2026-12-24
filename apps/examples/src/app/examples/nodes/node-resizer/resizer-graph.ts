import type { CoordinateExtent, Node } from '@wireloom/core';
import type { ResizeData } from './resize-data';

const style = { border: '1px solid #222', fontSize: '10px', backgroundColor: '#ddd', color: '#222' };

const node = (id: string, type: string, x: number, y: number, data: ResizeData, more: Partial<Node> = {}): Node => ({
  id,
  type,
  position: { x, y },
  data,
  style,
  ...more,
});

const extent: CoordinateExtent = [
  [500, 350],
  [700, 450],
];

export const resizerNodes: Node[] = [
  node('1', 'defaultResizer', 0, 0, { label: 'default resizer' }, { origin: [1, 1] }),
  node(
    '1a',
    'defaultResizer',
    0,
    60,
    {
      label: 'default resizer with min and max dimensions',
      minWidth: 100,
      minHeight: 80,
      maxWidth: 200,
      maxHeight: 200,
    },
    { width: 100, height: 80 },
  ),
  node(
    '1b',
    'defaultResizer',
    250,
    0,
    {
      label: 'default resizer with initial size and aspect ratio',
      keepAspectRatio: true,
      minWidth: 100,
      minHeight: 60,
      maxWidth: 400,
      maxHeight: 400,
    },
    { width: 174, height: 123 },
  ),
  node('2', 'customResizer', 0, 200, { label: 'custom resize icon' }, { width: 100, height: 60 }),
  node('3', 'verticalResizer', 250, 200, { label: 'vertical resizer' }),
  node(
    '3a',
    'verticalResizer',
    400,
    200,
    {
      label: 'vertical resizer with min/maxHeight and aspect ratio',
      minHeight: 50,
      maxHeight: 200,
      keepAspectRatio: true,
    },
    { height: 50 },
  ),
  node('4', 'horizontalResizer', 250, 300, {
    label: 'horizontal resizer with aspect ratio',
    keepAspectRatio: true,
    minHeight: 20,
    maxHeight: 80,
    maxWidth: 300,
  }),
  node('4a', 'horizontalResizer', 250, 400, { label: 'horizontal resizer with maxWidth', maxWidth: 300 }),
  node('5', 'defaultResizer', 700, 0, { label: 'Parent', keepAspectRatio: true }, { width: 300, height: 300 }),
  node(
    '5a',
    'defaultResizer',
    50,
    50,
    { label: 'Child with extent: parent' },
    { parentId: '5', extent: 'parent', width: 50, height: 100 },
  ),
  node(
    '5b',
    'defaultResizer',
    100,
    100,
    { label: 'Child with expandParent' },
    { parentId: '5', expandParent: true, width: 100, height: 100 },
  ),
  node(
    '5c',
    'defaultResizer',
    250,
    200,
    { label: 'Child with expandParent & keepAspectRatio', keepAspectRatio: true },
    { parentId: '5', expandParent: true, width: 100, height: 100 },
  ),
  node('6', 'bottomRightResizer', 500, 500, { label: 'Bottom Right with horizontal direction' }),
  node('7', 'fixedExtent', 500, 350, { label: 'Fixed Extent', extent }, { extent }),
].reverse();
