/* eslint no-restricted-imports: ["error", { "patterns": ["./*", "../*"] }] -- the proof: a plugin has the packages and nothing else */
import { DestroyRef, Directive, inject, signal, type Provider, type Signal } from '@angular/core';
import {
  injectFlow,
  injectFlowEvent,
  provideFlowBehavior,
  provideWireloom,
  withChangeInterceptors,
  withCommands,
  withKeymap,
  type FlowCommand,
  type FlowDocument,
} from '@wireloom/primitives';

/*
 * Two ways to extend a flow, as an application or a package would write them: with public API only. With this
 * name the file is type checked, linted and not shipped.
 */

/** What the plugin has seen, for the test. */
export interface BoardLog {
  readonly dragged: string[];
  readonly ended: string[];
}

const alignLeft: FlowCommand<undefined, number> = {
  id: 'board.alignLeft',
  canExecute: () => injectFlow().getSelectedNodes().length > 1,
  execute: () => {
    const flow = injectFlow();
    const nodes = flow.getSelectedNodes();
    const x = Math.min(...nodes.map(({ position }) => position.x));
    flow.transact(() => {
      for (const { id, position } of nodes) flow.updateNode(id, { position: { ...position, x } });
    });
    return nodes.length;
  },
};

/** A command with a key, nodes that never leave the board to the left, and a log of what was dragged. */
export function provideBoard(log: BoardLog): Provider[] {
  return [
    provideWireloom(
      withCommands(alignLeft),
      withKeymap({ 'Control+l': 'board.alignLeft' }),
      withChangeInterceptors((changes, next) => {
        next({
          ...changes,
          nodeChanges: changes.nodeChanges.map((change) =>
            change.type === 'position' && change.position
              ? { ...change, position: { ...change.position, x: Math.max(0, change.position.x) } }
              : change,
          ),
        });
      }),
    ),
    provideFlowBehavior(() => {
      injectFlowEvent('nodeDragStop', ({ node }) => log.dragged.push(node.id));
      inject(DestroyRef).onDestroy(() => log.ended.push('board'));
    }),
  ];
}

/** Keeps the document of the flow it is on. For `hostDirectives`, or as an attribute. */
@Directive({ selector: '[wlFlow][appAutosave]' })
export class Autosave {
  private readonly document = signal<FlowDocument | undefined>(undefined);
  readonly saved: Signal<FlowDocument | undefined> = this.document;

  constructor() {
    const flow = injectFlow();
    injectFlowEvent('nodeDragStop', () => {
      this.document.set(flow.toObject());
    });
  }
}
