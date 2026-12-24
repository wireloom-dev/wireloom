import { Component, ElementRef, input, signal, viewChildren, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { HandleType, Node, Position } from '@wireloom/kernel';
import { EdgesState, FlowMeasurer, FlowTransactions, HandleRegistry, NodesState, ViewportState } from '../contracts';
import {
  FakeEdgesState,
  FakeNodesState,
  FakeTransactions,
  FakeViewportState,
  createFlowInjector,
  provideFake,
} from '../testing-internal';
import type { HandleDescriptor } from '../types';

interface Place {
  readonly id: string;
  readonly type: HandleType;
  readonly position: Position;
  readonly style: string;
}

/** Nodes without any class or attribute of the library: only the registry knows what they are. */
@Component({
  template: `
    <div style="position: absolute; transform-origin: 0 0" [style.transform]="transform()">
      @for (id of ids(); track id) {
        <section #node style="position: relative; box-sizing: border-box; border: 2px solid" [style]="nodeStyle()">
          @for (place of places(); track place.id) {
            <i #handle style="position: absolute; width: 8px; height: 6px" [style]="place.style"></i>
          }
        </section>
      }
    </div>
  `,
})
class Canvas {
  readonly ids = input<readonly string[]>(['a']);
  readonly transform = signal('none');
  readonly nodeStyle = signal('width: 120px; height: 50px');
  readonly places = signal<readonly Place[]>([
    { id: 'in', type: 'target', position: 'left', style: 'left: -4px; top: 20px' },
    { id: 'out', type: 'source', position: 'right', style: 'left: 110px; top: 5px' },
    { id: 'out2', type: 'source', position: 'right', style: 'left: 110px; top: 30px' },
  ]);
  readonly nodes = viewChildren<string, ElementRef<HTMLElement>>('node', { read: ElementRef });
  readonly handles = viewChildren<string, ElementRef<HTMLElement>>('handle', { read: ElementRef });

  /** The handles of a canvas with one node, the last one first. */
  descriptors(): HandleDescriptor[] {
    return this.places()
      .flatMap(({ id, type, position }, i): HandleDescriptor[] => {
        const element = this.handles()[i]?.nativeElement;
        if (!element) return [];
        const yes = () => true;
        return [
          {
            nodeId: 'a',
            id,
            type,
            element,
            position: () => position,
            connectable: yes,
            connectableStart: yes,
            connectableEnd: yes,
            isValidConnection: () => undefined,
          },
        ];
      })
      .reverse();
  }
}

describe('DefaultFlowMeasurer in a browser', () => {
  async function setup(ids: readonly string[] = ['a']) {
    const fixture = TestBed.createComponent(Canvas);
    fixture.componentRef.setInput('ids', ids);
    await fixture.whenStable();
    const canvas = fixture.componentInstance;
    const providers: Provider[] = [
      { provide: NodesState, useClass: FakeNodesState },
      { provide: EdgesState, useClass: FakeEdgesState },
      FakeTransactions,
      { provide: FlowTransactions, useExisting: FakeTransactions },
      FakeViewportState,
      { provide: ViewportState, useExisting: FakeViewportState },
      provideFake(HandleRegistry, { handlesOf: () => (ids.length === 1 ? canvas.descriptors() : []) }),
    ];
    const injector = createFlowInjector(...providers);
    const state = injector.get(NodesState);
    state.setNodes(ids.map((id): Node => ({ id, position: { x: 0, y: 0 }, data: {} })));
    return {
      fixture,
      canvas,
      state,
      measurer: injector.get(FlowMeasurer),
      viewport: injector.get(FakeViewportState),
      transactions: injector.get(FakeTransactions),
    };
  }

  const elementOf = (canvas: Canvas, index = 0): HTMLElement => {
    const element = canvas.nodes()[index]?.nativeElement;
    if (!element) throw new Error('no node');
    return element;
  };

  it('measures the same at every zoom', async () => {
    const { fixture, canvas, state, measurer, viewport } = await setup();
    measurer.observeNode('a', elementOf(canvas));
    const results: unknown[] = [];
    for (const zoom of [1, 0.5, 2]) {
      canvas.transform.set(`translate(30px, 10px) scale(${zoom.toString()})`);
      await fixture.whenStable();
      viewport.viewport.set({ x: 30, y: 10, zoom });
      measurer.request(['a']);
      measurer.flush();
      results.push({ size: state.measured('a'), handles: state.handles('a') });
    }
    // The offsets are those of the padding box, 2 pixels inside the border; the handles of a type
    // are in the order of the document.
    const handle = { nodeId: 'a', width: 8, height: 6 };
    const expected = {
      size: { width: 120, height: 50 },
      handles: {
        target: [{ ...handle, id: 'in', type: 'target', position: 'left', x: -2, y: 22 }],
        source: [
          { ...handle, id: 'out', type: 'source', position: 'right', x: 112, y: 7 },
          { ...handle, id: 'out2', type: 'source', position: 'right', x: 112, y: 32 },
        ],
      },
    };
    expect(results).toEqual([expected, expected, expected]);
  });

  it('follows the size of a node', async () => {
    const { fixture, canvas, state, measurer } = await setup();
    const end = measurer.observeNode('a', elementOf(canvas));
    await expect.poll(() => state.measured('a')).toEqual({ width: 120, height: 50 });
    canvas.nodeStyle.set('width: 200px; height: 80px');
    await expect.poll(() => state.measured('a')).toEqual({ width: 200, height: 80 });
    end();
    await fixture.whenStable();
  });

  it('measures what a signal that was just written puts on the screen', async () => {
    const { canvas, state, measurer } = await setup();
    measurer.observeNode('a', elementOf(canvas));
    await expect.poll(() => state.handles('a')?.target).toHaveLength(1);
    // As an application does it: the request comes before Angular has rendered the new handles.
    canvas.places.set([{ id: 'only', type: 'target', position: 'top', style: 'left: 50px; top: 0' }]);
    measurer.request(['a']);
    await expect.poll(() => state.handles('a')?.source).toBeNull();
    expect(state.handles('a')?.target).toMatchObject([{ id: 'only', x: 52, y: 2 }]);
  });

  it('measures a thousand new nodes in one pass and one transaction', async () => {
    const ids = Array.from({ length: 1000 }, (_, i) => `n${i.toString()}`);
    const { canvas, state, measurer, transactions } = await setup(ids);
    const setMeasurements = vi.spyOn(state, 'setMeasurements');
    ids.forEach((id, i) => {
      measurer.observeNode(id, elementOf(canvas, i));
    });
    await expect.poll(() => state.nodesInitialized(), { timeout: 10_000 }).toBe(true);
    // Long enough for the first reports of the ResizeObserver, which find nothing new.
    for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(setMeasurements).toHaveBeenCalledTimes(1);
    expect(transactions.committed).toHaveLength(1);
    expect(transactions.committed[0]?.nodeChanges).toHaveLength(1000);
  });

  it('follows the size of the container', async () => {
    const { canvas, measurer, viewport } = await setup();
    const container = elementOf(canvas);
    measurer.observeContainer(container);
    await expect.poll(() => viewport.size()).toEqual({ width: 120, height: 50 });
    canvas.nodeStyle.set('width: 300px; height: 90px');
    await expect.poll(() => viewport.size()).toEqual({ width: 300, height: 90 });
    const { x, y, width, height } = container.getBoundingClientRect();
    expect(measurer.containerRect()).toEqual({ x, y, width, height });
  });
});
