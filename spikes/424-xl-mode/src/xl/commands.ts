import { inject, type Provider } from '@angular/core';
import { provideFlowCommand, provideFlowGesture, provideFlowKeys } from '@wireloom/primitives';
import { FarNodeGesture } from './far-node-gesture';
import { XlStore } from './xl-store';

/** What the keys do, on the whole document and not only on the nodes that are real. */
export function provideXlCommands(): Provider[] {
  const command = (id: string, title: string, run: (store: XlStore) => Promise<unknown>): Provider[] =>
    provideFlowCommand({ id, title, execute: () => run(inject(XlStore)) });
  return [
    command('xl.delete', 'Delete the selection', (store) => store.send({ do: 'delete' })),
    command('xl.undo', 'Undo', (store) => store.send({ do: 'undo' })),
    command('xl.redo', 'Redo', (store) => store.send({ do: 'redo' })),
    command('xl.select-all', 'Select everything', (store) => store.send({ do: 'select', nodes: 'all' })),
    provideFlowKeys([
      { keyCode: ['Backspace', 'Delete'], command: 'xl.delete' },
      { keyCode: ['Control+z', 'Meta+z'], command: 'xl.undo' },
      { keyCode: ['Control+y', 'Meta+Shift+z'], command: 'xl.redo' },
      { keyCode: ['Control+a', 'Meta+a'], command: 'xl.select-all' },
    ]),
    provideFlowGesture(FarNodeGesture),
  ];
}
