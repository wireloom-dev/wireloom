// Checked by `pnpm typecheck`; nothing here runs.
import { expectTypeOf } from 'vitest';

import type {
  CommittedTransaction,
  Edge,
  EdgeChange,
  FlowToolResult,
  InternalNode,
  JsonSchema,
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
expectTypeOf<TransactionOrigin>().toEqualTypeOf<'user' | 'api' | 'remote' | 'history' | 'agent' | 'derived'>();
expectTypeOf<keyof TransactionMeta>().toEqualTypeOf<'origin' | 'label' | 'gesture' | 'live'>();
expectTypeOf<CommittedTransaction<Count, Weighted>['inverse']['nodeChanges'][number]>().toEqualTypeOf<
  NodeChange<Count>
>();
expectTypeOf<CommittedTransaction<Count, Weighted>['edgeChanges'][number]>().toEqualTypeOf<EdgeChange<Weighted>>();

// The tool vocabulary: an answer narrows on `ok`, a schema holds only the supported keywords.
declare const answer: FlowToolResult<{ added: string[] }>;
if (answer.ok) expectTypeOf(answer.result.added).toEqualTypeOf<string[]>();
else
  expectTypeOf(answer.error.code).toEqualTypeOf<
    'invalid-input' | 'unknown-tool' | 'unavailable' | 'rejected' | 'failed'
  >();
export const schema: JsonSchema = { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } } };
// @ts-expect-error: `pattern` is outside the supported subset
export const unsupported: JsonSchema = { type: 'string', pattern: 'a' };
