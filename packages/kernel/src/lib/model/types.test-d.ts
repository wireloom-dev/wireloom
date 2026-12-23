// Checked by `pnpm typecheck`; nothing here runs.
import { expectTypeOf } from 'vitest';

import type {
  CommittedTransaction,
  Edge,
  EdgeChange,
  InternalNode,
  Node,
  NodeChange,
  Position,
  TransactionMeta,
  TransactionOrigin,
  XYPosition,
} from './index.js';

type Count = Node<{ count: number }, 'count'>;
expectTypeOf<Count['data']>().toEqualTypeOf<{ count: number }>();
expectTypeOf<Count['type']>().toEqualTypeOf<'count'>();
// @ts-expect-error: a node with a type argument requires `type`
export const untyped: Count = { id: '1', position: { x: 0, y: 0 }, data: { count: 1 } };
export const anyType: Node<{ count: number }> = { id: '1', position: { x: 0, y: 0 }, data: { count: 1 } };

// A union of node types narrows on `type`.
declare const either: Count | Node<{ text: string }, 'text'>;
if (either.type === 'text') expectTypeOf(either.data).toEqualTypeOf<{ text: string }>();

type Weighted = Edge<{ weight: number }, 'weighted'>;
expectTypeOf<Weighted['data']>().toEqualTypeOf<{ weight: number } | undefined>();
expectTypeOf<Weighted['type']>().toEqualTypeOf<'weighted' | undefined>();

expectTypeOf<InternalNode<Count>['internals']['userNode']>().toEqualTypeOf<Count>();
expectTypeOf<InternalNode<Count>['data']>().toEqualTypeOf<{ count: number }>();
expectTypeOf<InternalNode['internals']['positionAbsolute']>().toEqualTypeOf<Readonly<XYPosition>>();

expectTypeOf<Position>().toEqualTypeOf<'left' | 'top' | 'right' | 'bottom'>();
expectTypeOf<TransactionOrigin>().toEqualTypeOf<'user' | 'api' | 'remote' | 'history'>();
expectTypeOf<keyof TransactionMeta>().toEqualTypeOf<'origin' | 'label' | 'gesture' | 'live'>();
expectTypeOf<CommittedTransaction<Count, Weighted>['inverse']['nodeChanges'][number]>().toEqualTypeOf<
  NodeChange<Count>
>();
expectTypeOf<CommittedTransaction<Count, Weighted>['edgeChanges'][number]>().toEqualTypeOf<EdgeChange<Weighted>>();
