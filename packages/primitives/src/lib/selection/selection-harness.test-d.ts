import { ElementRef, Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SelectionState } from '../contracts';
import { at, createDragFlow, type Setup } from '../drag/drag-harness.test-d';
import { startPaneEvents } from '../pane/pane-events';
import { targetOf, testNode } from '../testing-internal';
import type { FlowSelection } from '../types';
import { startClickSelection, startSelectionEvents } from './start-selection';

/*
 * What the specs of this directory share: the flow of the drag specs with the behaviours of the pane and the
 * selection. With this name it may use the test helpers, is type checked, and is neither run nor shipped.
 */

export const onEdge = (id: string) => targetOf({ kind: 'edge', id }, { boundaries: ['nopan'] });

/** Three nodes of 100 by 40 in a row, 200 apart, with an edge between neighbours. */
export const row = () => ({
  nodes: [testNode('a', 0, 0), testNode('b', 200, 0), testNode('c', 400, 0)],
  edges: [
    { id: 'ab', source: 'a', target: 'b' },
    { id: 'bc', source: 'b', target: 'c' },
  ],
});

export function createSelectionFlow(setup: Partial<Setup> = {}) {
  const flow = createDragFlow({ ...row(), ...setup });
  const { injector, events, driver, keys } = flow;
  // As the scope of a flow does it.
  const run = Injector.create({
    providers: [{ provide: ElementRef, useValue: new ElementRef(document.createElement('div')) }],
    parent: injector,
  });
  runInInjectionContext(run, () => {
    startPaneEvents();
    startClickSelection();
    startSelectionEvents();
  });
  const selection = injector.get(SelectionState);
  const told: FlowSelection[] = [];
  events.on('selectionChange', (payload) => told.push(payload));
  const names: string[] = [];
  for (const name of ['selectionStart', 'selectionEnd', 'paneClick', 'selectionClick', 'selectionContextMenu'] as const)
    events.on(name, () => names.push(name));
  TestBed.tick();
  return {
    ...flow,
    selection,
    /** What `(selectionChange)` has carried, as ids. */
    told: () => told.splice(0).map(({ nodes, edges }) => [nodes.map(({ id }) => id), edges.map(({ id }) => id)]),
    /** The other outputs, in order. */
    names,
    /** The ids of the selected nodes and edges, sorted. */
    ids: () => [[...selection.nodeIds()].sort(), [...selection.edgeIds()].sort()],
    /** Presses with the selection key and moves to every point. */
    draw: (from: readonly [number, number], ...points: readonly (readonly [number, number])[]): void => {
      keys.set(['selection']);
      driver.down(at(...from));
      for (const point of points) driver.move(at(...point));
    },
  };
}
