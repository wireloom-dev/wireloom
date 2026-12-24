import {
  Component,
  DestroyRef,
  Directive,
  ViewEncapsulation,
  inject,
  signal,
  type Provider,
  type Type,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  FlowProvider,
  Wireloom,
  type CommittedTransaction,
  type Edge,
  type EdgeChangeset,
  type Node,
  type NodeChangeset,
  type XYPosition,
} from '@wireloom/core';
import {
  WlEdge,
  WlEdgeLayer,
  WlFlow,
  WlHandle,
  WlNode,
  WlPane,
  WlViewport,
  injectFlowRuntime,
} from '@wireloom/primitives';
import { FlowHarness, provideWireloomTesting, type PointerOptions } from '@wireloom/primitives/testing';
import { WlEditableEdges, editableEdgePaths, type EdgePointLabels } from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

/** Of a node at the top level of 150 by 40, with its handles in the middle of the bottom and the top. */
const at = (id: string, x: number, y: number): Node => ({ id, position: { x, y }, data: {} });

/**
 * `ab` is a line with the points (200, 100) and (400, 200) from (75, 40) to (675, 300). `ac` has no points and `cb`
 * is an edge of the library.
 */
export const diagram = (): { nodes: Node[]; edges: Edge[] } => ({
  nodes: [at('a', 0, 0), at('b', 600, 300), at('c', 0, 300)],
  edges: [
    {
      id: 'ab',
      source: 'a',
      target: 'b',
      type: 'editable-linear',
      selected: true,
      pathOptions: {
        points: [
          { x: 200, y: 100 },
          { x: 400, y: 200 },
        ],
      },
    },
    { id: 'ac', source: 'a', target: 'c', type: 'editable-linear' },
    { id: 'cb', source: 'c', target: 'b' },
  ],
});

/** The state of a page, which starts with {@link diagram}. */
@Directive()
export abstract class Page {
  readonly nodes = signal(diagram().nodes);
  readonly edges = signal(diagram().edges);
  readonly on = signal(true);
  readonly shown = signal(true);
  readonly snap = signal(false);
  readonly selectable = signal(true);
  readonly zoomOnPinch = signal(true);
  readonly noKeyboard = signal(false);
  readonly canEdit = signal<((edge: Edge) => boolean) | undefined>(undefined);
  readonly labels = signal<Partial<EdgePointLabels>>({});
  readonly types = signal<readonly string[]>(Object.keys(editableEdgePaths));
}

const inputs = `[wlEditableEdges]="on()" [canEditEdge]="canEdit()" [edgePointLabels]="labels()"
  [editableEdgeTypes]="types()"`;
export const bound = `[(nodes)]="nodes" [(edges)]="edges" [snapToGrid]="snap()" [snapGrid]="[20, 20]"
  [elementsSelectable]="selectable()" [zoomOnPinch]="zoomOnPinch()" [disableKeyboardA11y]="noKeyboard()"`;

@Component({
  imports: [WlEditableEdges, Wireloom],
  template: `@if (shown()) {
    <wire-loom ${inputs} ${bound} />
  }`,
  encapsulation: ViewEncapsulation.None,
})
export class Editor extends Page {}

@Component({
  imports: [FlowProvider, WlEditableEdges, Wireloom],
  template: `<wl-flow-provider ${inputs}><wire-loom ${bound} /></wl-flow-provider>`,
  encapsulation: ViewEncapsulation.None,
})
export class EditorInProvider extends Page {}

/** The flow keeps the diagram itself. */
@Component({
  imports: [WlEditableEdges, Wireloom],
  template: `<wire-loom wlEditableEdges [defaultNodes]="nodes()" [defaultEdges]="edges()" />`,
  encapsulation: ViewEncapsulation.None,
})
export class Uncontrolled extends Page {}

/** An edge that is written in the template. */
@Component({
  imports: [WlEditableEdges, WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlViewport],
  template: `<div wlFlow wlEditableEdges>
    <div wlPane></div>
    <div wlViewport>
      <svg wlEdgeLayer>
        <g wlEdge id="ab" type="editable-linear" source="a" target="b" [selected]="true"></g>
      </svg>
      @for (node of nodes(); track node.id) {
        <div wlNode [id]="node.id" [position]="node.position">
          <i wlHandle type="target" position="top"></i>
          <i wlHandle type="source" position="bottom"></i>
        </div>
      }
    </div>
  </div>`,
  encapsulation: ViewEncapsulation.None,
})
export class InTemplate extends Page {}

/** Moves every node that gets a position 7 to the right of it, as something that snaps would. */
@Directive({ selector: '[appShift]' })
export class Shift {
  constructor() {
    const { transactions } = injectFlowRuntime();
    const end = transactions.intercept((changes, next) => {
      const nodeChanges = changes.nodeChanges.map((change) =>
        change.type === 'position' && change.position
          ? { ...change, position: { x: change.position.x + 7, y: change.position.y } }
          : change,
      );
      next({ ...changes, nodeChanges });
    });
    inject(DestroyRef).onDestroy(end);
  }
}

/** The plugin is named last, so it sees what the other one has made of a change. */
@Component({
  imports: [Wireloom, Shift, WlEditableEdges],
  template: `<wire-loom wlEditableEdges appShift ${bound} />`,
  encapsulation: ViewEncapsulation.None,
})
export class AfterAnother extends Page {}

/** An application that owns the state and applies the changes itself, while `accepts` says so. */
@Component({
  imports: [WlEditableEdges, Wireloom],
  template: `<wire-loom
    controlled
    ${inputs}
    [nodes]="nodes()"
    [edges]="edges()"
    (nodeChanges)="changeNodes($event)"
    (edgeChanges)="changeEdges($event)"
  />`,
  encapsulation: ViewEncapsulation.None,
})
export class Controlled extends Page {
  accepts = true;
  changeNodes(changes: NodeChangeset): void {
    if (this.accepts) this.nodes.update((nodes) => changes.applyTo(nodes));
  }
  changeEdges(changes: EdgeChangeset): void {
    if (this.accepts) this.edges.update((edges) => changes.applyTo(edges));
  }
}

/** Opens a page, after `prepare` has changed its state. */
export async function open<T extends Page>(page: Type<T>, prepare?: (page: T) => void, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(page);
  prepare?.(fixture.componentInstance);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => {
    const isStep = [...step.nodeChanges, ...step.edgeChanges].some(
      ({ type }) => type !== 'select' && type !== 'dimensions',
    );
    if (isStep && step.meta.origin !== 'history') steps.push(step);
  });
  const root = fixture.nativeElement as HTMLElement;
  const { commands, transactions } = flow.runtime;
  const { driver } = flow;
  const edge = (id: string) => fixture.componentInstance.edges().find((each) => each.id === id);
  const control = (name: string): HTMLButtonElement => {
    const found = root.querySelector<HTMLButtonElement>(`button[aria-label^="${name}"]`);
    if (!found) throw new Error(`There is no "${name}".`);
    return found;
  };
  return {
    page: fixture.componentInstance,
    fixture,
    flow,
    driver,
    root,
    steps,
    edge,
    control,
    points: (id = 'ab') => edge(id)?.pathOptions?.points ?? [],
    /** What is drawn. The application gets the points when the gesture has ended. */
    drawn: (id = 'ab') => flow.runtime.edges.edge(id)?.pathOptions?.points ?? [],
    path: (id = 'ab') => root.querySelector(`[data-id="${id}"] .angular-flow__edge-path`)?.getAttribute('d'),
    controls: () => [...root.querySelectorAll('.wl-edge-point')].map((button) => button.getAttribute('aria-label')),
    drag: async (name: string, from: XYPosition, to: XYPosition, options: PointerOptions = {}): Promise<void> => {
      driver.drag(from, to, { on: control(name), ...options });
      await flow.settle();
    },
    run: async <Result>(id: string, input: unknown): Promise<Result> => {
      const result = await commands.execute(id, input);
      await flow.settle();
      return result as Result;
    },
    /** Takes back the last step, as the plugin for undo does. Plugins do not import each other. */
    undo: async (): Promise<void> => {
      const step = steps.pop();
      if (!step) throw new Error('There is no step.');
      transactions.commit(step.inverse, { origin: 'history' });
      await flow.settle();
    },
    /** With the page in the document, so that something can have the focus. */
    attach: (): (() => void) => {
      document.body.append(root);
      return () => {
        root.remove();
      };
    },
  };
}
