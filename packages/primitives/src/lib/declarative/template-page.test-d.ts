import {
  Component,
  ViewEncapsulation,
  inject,
  input,
  signal,
  viewChild,
  type Provider,
  type WritableSignal,
} from '@angular/core';
import type { Connection, NodeChangeset, XYPosition } from '@wireloom/kernel';
import { ManualClock } from '../clock';
import {
  EdgesState,
  FlowClock,
  FlowDeletion,
  FlowTransactions,
  HandleRegistry,
  InputPipeline,
  NodesState,
} from '../contracts';
import { WlEdge, WlEdgeLayer } from '../edge';
import { WlFlow } from '../flow';
import { WlHandle } from '../handle';
import { WlNode } from '../node';
import { WlPane } from '../pane';
import { RenderCounter, SampleDriver, render, targetOf } from '../testing-internal';
import { FLOW_OVERRIDES } from '../tokens';
import type { FlowElements, ReconnectEvent } from '../types';
import { WlViewport } from '../viewport';

/*
 * What the specs of this directory share: a page as an application writes it, without an array and without a
 * type map. With this name it may use the test helpers, is type checked, and is neither run nor shipped.
 */

/** A thing of the application that is a node on the page. */
export interface Task {
  readonly id: string;
  readonly position: WritableSignal<XYPosition>;
  readonly selected: WritableSignal<boolean>;
  readonly parentId?: string;
}
export interface Link {
  readonly id: string;
  readonly from: string;
  readonly to: string;
}

export const task = (id: string, x: number, y: number, parentId?: string): Task => ({
  id,
  position: signal({ x, y }),
  selected: signal(false),
  ...(parentId && { parentId }),
});

/** The flow of the page, as a component inside of it gets it. */
@Component({ selector: 'app-probe', encapsulation: ViewEncapsulation.None, template: '' })
export class Probe {
  readonly nodes = inject(NodesState);
  readonly edges = inject(EdgesState);
  readonly handles = inject(HandleRegistry);
  readonly transactions = inject(FlowTransactions);
}

/** What runs when the view of a node or an edge runs. */
export const renders = new RenderCounter();

/** A component of the application that is a node: no wrapper around it, inputs of its own. */
@Component({
  selector: 'app-card',
  encapsulation: ViewEncapsulation.None,
  imports: [WlHandle],
  hostDirectives: [
    {
      directive: WlNode,
      inputs: ['id', 'position', 'selected', 'parentId', 'width', 'height'],
      outputs: ['positionChange', 'selectedChange'],
    },
  ],
  template: `
    {{ count() }}<b>{{ title() }}</b> <span wlHandle type="target" position="left"></span>
    <span wlHandle type="source" position="right"></span>
  `,
})
export class Card {
  private readonly node = inject(WlNode);
  readonly title = input('');

  protected count(): string {
    // A card that shows where it is runs when it moves.
    this.node.context.positionAbsoluteX();
    return renders.count(this.node.id());
  }
}

/** An edge with a view of its own. */
@Component({
  selector: 'g[appLink]',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [{ directive: WlEdge, inputs: ['id', 'source', 'target'] }],
  template: `<svg:path [attr.d]="path()" />`,
})
export class LinkView {
  private readonly edge = inject(WlEdge);
  protected path(): string {
    renders.count(this.edge.id());
    return this.edge.path();
  }
}

/** The page of ADR-0016: edges first, and every state the application's own. */
@Component({
  selector: 'app-page',
  encapsulation: ViewEncapsulation.None,
  imports: [Card, LinkView, Probe, WlEdgeLayer, WlFlow, WlPane, WlViewport],
  template: `
    <div
      wlFlow
      (nodeChanges)="changed($event)"
      (connect)="connected.push($event)"
      (reconnect)="reconnected.push($event)"
      (delete)="deleted.push($event)"
      (flowError)="errors.push($event.code)"
      [beforeDelete]="beforeDelete()"
    >
      <app-probe />
      <div wlPane></div>
      <div wlViewport>
        <svg wlEdgeLayer>
          @for (link of links(); track link.id) {
            <svg:g appLink [id]="link.id" [source]="link.from" [target]="link.to" />
          }
        </svg>
        @for (task of tasks(); track task) {
          <app-card
            [id]="task.id"
            [(position)]="task.position"
            [(selected)]="task.selected"
            [parentId]="task.parentId"
            [title]="task.id"
            width="100"
            height="40"
          />
        }
      </div>
    </div>
  `,
})
export class Board {
  readonly tasks = signal<readonly Task[]>([task('a', 0, 0), task('b', 200, 100), task('c', 400, 0)]);
  readonly links = signal<readonly Link[]>([{ id: 'ab', from: 'a', to: 'b' }]);
  readonly beforeDelete = signal<((elements: FlowElements) => boolean) | undefined>(undefined);
  readonly probe = viewChild.required(Probe);
  readonly pipeline = viewChild.required(WlFlow, { read: InputPipeline });
  readonly deletion = viewChild.required(WlFlow, { read: FlowDeletion });

  readonly connected: Connection[] = [];
  readonly reconnected: ReconnectEvent[] = [];
  readonly deleted: FlowElements[] = [];
  readonly errors: string[] = [];
  /** What the application does with the changes, before they are applied. */
  handle: (changes: NodeChangeset) => void = () => undefined;

  protected changed(changes: NodeChangeset): void {
    this.handle(changes);
  }
}

export const onNode = (id: string) => targetOf({ kind: 'node', id }, { boundaries: ['nopan'] });

export async function open(providers: readonly Provider[] = []) {
  const clock = new ManualClock();
  const page = await render(Board, [
    { provide: FLOW_OVERRIDES, useValue: [{ provide: FlowClock, useValue: clock }] },
    ...providers,
  ]);
  const { component, host } = page;
  const { nodes, edges } = component.probe();
  // As after the first render in a browser: a drag needs the measured size.
  nodes.setMeasurements(nodes.ids().map((id) => ({ id, dimensions: { width: 100, height: 40 } })));
  return {
    ...page,
    clock,
    nodes,
    edges,
    driver: new SampleDriver(component.pipeline(), clock),
    task: (id: string): Task => {
      const found = component.tasks().find((other) => other.id === id);
      if (!found) throw new Error(`There is no task "${id}".`);
      return found;
    },
    cards: () => [...host.querySelectorAll('app-card')],
    paths: () => [...host.querySelectorAll('path')].map((path) => path.getAttribute('d')),
  };
}
