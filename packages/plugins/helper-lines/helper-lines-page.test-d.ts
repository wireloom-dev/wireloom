import { Component, Directive, ViewEncapsulation, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  FlowProvider,
  Wireloom,
  type CommittedTransaction,
  type ControlPosition,
  type CoordinateExtent,
  type Edge,
  type KeyCode,
  type Node,
  type NodeOrigin,
  type XYPosition,
} from '@wireloom/core';
import { NodeResizeControl } from '@wireloom/core/node-resizer';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { WlHelperLines } from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

const node = (id: string, x: number, y: number, rest: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: {},
  ...rest,
});

/** Nodes of 150 by 40, far enough from each other that nothing is in line by chance. `a` is the one that moves. */
@Directive()
export abstract class Page {
  readonly nodes = signal<Node[]>([node('a', 0, 0), node('b', 211, 207)]);
  readonly edges = signal<Edge[]>([]);
  readonly on = signal(true);
  readonly tolerance = signal(5);
  readonly reach = signal(400);
  readonly offKey = signal<KeyCode | null>('Alt');
  readonly grid = signal(false);
  readonly nodeExtent = signal<CoordinateExtent>([
    [-Infinity, -Infinity],
    [Infinity, Infinity],
  ]);
  readonly nodeOrigin = signal<NodeOrigin>([0, 0]);
  readonly control = signal<ControlPosition>('bottom-right');
  readonly keepAspectRatio = signal(false);
  readonly direction = signal<'horizontal' | undefined>(undefined);
  readonly maxWidth = signal(1000);
  readonly sizes: string[] = [];
  readonly shown = signal(true);
  readonly culling = signal(false);
}

@Component({
  imports: [NodeResizeControl, WlHelperLines, Wireloom],
  template: `@if (shown()) {
    <wire-loom
      [wlHelperLines]="on()"
      [helperLinesTolerance]="tolerance()"
      [helperLinesReach]="reach()"
      [helperLinesOffKey]="offKey()"
      [(nodes)]="nodes"
      [(edges)]="edges"
      [snapToGrid]="grid()"
      [snapGrid]="[20, 20]"
      [nodeExtent]="nodeExtent()"
      [nodeOrigin]="nodeOrigin()"
      [onlyRenderVisibleElements]="culling()"
      ><wl-node-resize-control
        nodeId="a"
        class="control"
        [position]="control()"
        [keepAspectRatio]="keepAspectRatio()"
        [resizeDirection]="direction()"
        [maxWidth]="maxWidth()"
        (resize)="sizes.push('to ' + $event.params.width)"
        (resizeEnd)="sizes.push('end ' + $event.params.width)"
    /></wire-loom>
  }`,
  encapsulation: ViewEncapsulation.None,
})
export class OnFlow extends Page {}

@Component({
  imports: [FlowProvider, WlHelperLines, Wireloom],
  template: `<wl-flow-provider wlHelperLines><wire-loom [(nodes)]="nodes" [(edges)]="edges" /></wl-flow-provider>`,
  encapsulation: ViewEncapsulation.None,
})
export class OnProvider extends Page {}

@Component({
  imports: [Wireloom],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" />`,
  encapsulation: ViewEncapsulation.None,
})
export class Without extends Page {}

export { node };

/** Opens a page, after `prepare` has changed its state. */
export async function open<T extends Page>(page: Type<T>, prepare?: (page: T) => void, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(page);
  prepare?.(fixture.componentInstance);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => steps.push(step));
  const root = fixture.nativeElement as HTMLElement;

  /** The guides, each with its kind and its ends. */
  const guides = (): string[] => {
    const path = root.querySelector('.angular-flow__viewport .wl-helper-lines path')?.getAttribute('d') ?? '';
    return path.split('M').filter(Boolean);
  };
  /** Where the pointer was when the node began to follow it. */
  let start: XYPosition = { x: 0, y: 0 };
  /** Presses `a` or another node, and moves it by a distance in flow units. The button stays down. */
  const hold = async (delta: XYPosition, id = 'a', on?: Element): Promise<void> => {
    const { zoom, x, y } = flow.viewport();
    const element = on ?? flow.node(id).element;
    const box = flow.node(id).bounds();
    const from = { x: (box.x + box.width / 2) * zoom + x, y: (box.y + box.height / 2) * zoom + y };
    flow.driver.down(from, { on: element });
    // The node follows from where the threshold is passed.
    const begin = on ? from : { x: from.x + 2, y: from.y };
    if (!on) flow.driver.move(begin);
    start = begin;
    await move(delta);
  };
  const move = async (delta: XYPosition): Promise<void> => {
    const { zoom } = flow.viewport();
    flow.driver.move({ x: start.x + delta.x * zoom, y: start.y + delta.y * zoom });
    await flow.settle();
  };
  const drop = async (): Promise<void> => {
    flow.driver.up();
    await flow.settle();
  };
  /** Presses the control of `a` and moves it. */
  const pull = (delta: XYPosition): Promise<void> => {
    const element = root.querySelector('.control');
    if (!element) throw new Error('No control.');
    return hold(delta, 'a', element);
  };
  const at = (id: string): XYPosition => flow.node(id).position();
  return { page: fixture.componentInstance, fixture, root, flow, steps, guides, hold, move, drop, pull, at };
}
