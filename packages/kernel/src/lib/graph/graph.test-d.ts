// Checked by `pnpm typecheck`; nothing here runs.
import { expectTypeOf } from 'vitest';

import type { InternalNode, Node, NodeGeometry } from '../model/index.js';
import { changeParent, getNodesInside, isNode, toInternalNode } from './index.js';

type Count = Node<{ count: number }, 'count'>;
declare const count: Count;
declare const geometry: NodeGeometry;

const view = toInternalNode(count, geometry);
expectTypeOf(view).toEqualTypeOf<InternalNode<Count>>();
expectTypeOf(changeParent(count, null, new Map([['a', view]]))).toEqualTypeOf<Count>();
expectTypeOf(getNodesInside(new Map([['a', view]]), { x: 0, y: 0, width: 1, height: 1 })).toEqualTypeOf<
  InternalNode<Count>[]
>();

// An internal node is read-only at every level that upstream mutates.
// @ts-expect-error: read-only
view.internals.positionAbsolute.x = 1;
// @ts-expect-error: read-only
view.internals.positionAbsolute = { x: 0, y: 0 };
// @ts-expect-error: read-only
view.internals.z = 1;
// @ts-expect-error: read-only
view.measured.width = 1;
// @ts-expect-error: read-only
view.internals = { ...view.internals };
// @ts-expect-error: read-only
geometry.positionAbsolute.x = 1;

declare const anything: unknown;
if (isNode<Count>(anything)) expectTypeOf(anything).toEqualTypeOf<Count>();
if (isNode(anything)) expectTypeOf(anything).toEqualTypeOf<Node>();
