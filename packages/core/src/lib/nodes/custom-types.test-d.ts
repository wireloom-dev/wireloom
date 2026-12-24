// What the compiler knows about a custom node when an application names its node types once.
// Checked by `pnpm typecheck`; nothing here runs. The templates of flow/wireloom.types.spec.ts
// check the same with the compiler of Angular.
import { input, type InputSignal } from '@angular/core';
import type { Node } from '@wireloom/kernel';
import { injectNodeContext, type NodeProps, type NodeTemplateContext, type OfType } from '@wireloom/primitives';
import type { WlNodeType } from './index';

type TaskNode = Node<{ title: string }, 'task'>;
type NoteNode = Node<{ text: string }, 'note'>;
type AppNode = TaskNode | NoteNode;

/** The context a template gets from the guard of the directive. */
type ContextOf<NodeType extends Node, Name extends string> = NodeTemplateContext<OfType<NodeType, Name>>;

declare function directive<NodeType extends Node, Name extends string>(): WlNodeType<NodeType, Name>;
declare const context: unknown;
declare const guard: typeof WlNodeType.ngTemplateContextGuard;

describe('the template of a node type', () => {
  it('knows the data of the member of the union with that name', () => {
    if (guard(directive<AppNode, 'task'>(), context)) {
      expectTypeOf(context).toEqualTypeOf<ContextOf<AppNode, 'task'>>();
      expectTypeOf(context.data).toEqualTypeOf<{ title: string }>();
      expectTypeOf(context.$implicit.data).toEqualTypeOf<{ title: string }>();
      expectTypeOf(context.$implicit.type).toEqualTypeOf<'task'>();
    }
    if (guard(directive<AppNode, 'note'>(), context)) {
      expectTypeOf(context.data).toEqualTypeOf<{ text: string }>();
    }
  });

  it('knows no more than the union for a name that is not in it', () => {
    if (guard(directive<AppNode, 'other'>(), context)) {
      expectTypeOf(context.data).toEqualTypeOf<{ title: string } | { text: string }>();
    }
  });
});

describe('the component of a node type', () => {
  it('declares inputs whose types come from the union', () => {
    const data = input.required<NodeProps<OfType<AppNode, 'task'>>['data']>();
    expectTypeOf(data).toEqualTypeOf<InputSignal<{ title: string }>>();
    // @ts-expect-error -- a task has no text
    expectTypeOf(data().text);
    expectTypeOf(input<NodeProps<TaskNode>['positionAbsoluteX']>(0)).toEqualTypeOf<InputSignal<number>>();
  });

  it('narrows the context of a union by the type', () => {
    const node = injectNodeContext<AppNode>();
    expectTypeOf(node.data()).toEqualTypeOf<{ title: string } | { text: string }>();
    expectTypeOf(injectNodeContext<NoteNode>().data()).toEqualTypeOf<{ text: string }>();
  });
});
