import { ApplicationRef, runInInjectionContext, type DebugElement } from '@angular/core';
import type { Connection, HandleType, Viewport, XYPosition } from '@wireloom/kernel';
import { ManualClock, WlFlow, injectFlowRuntime, type FlowRuntime } from '@wireloom/primitives';
import { act, found, toContainer } from './acting';
import { EdgeHarness } from './edge-harness';
import type { HandleHarness } from './handle-harness';
import { NodeHarness } from './node-harness';
import { SampleDriver } from './sample-driver';

/** Milliseconds between two frames of a `ManualClock`. */
const FRAME = 16;

/**
 * A flow in a test: a `<wire-loom>` or an element with `wlFlow`. It finds nodes and edges by their id, and acts as
 * a user does, through the input and the commands of the flow. Nothing in it depends on a class name, a test
 * runner or a layout.
 *
 * Every method that acts is done when the state and the page show the result, so there is nothing to wait for
 * after it. Points and distances are in flow coordinates.
 *
 * @example
 * ```ts
 * TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
 * const flow = FlowHarness.find(TestBed.createComponent(Editor));
 *
 * await flow.connect({ source: 'a', target: 'b' });
 * await flow.node('b').drag({ x: 100, y: 0 });
 *
 * expect(flow.edgeIds()).toEqual(['test-edge-1']);
 * expect(flow.node('b').position()).toEqual({ x: 300, y: 0 });
 * ```
 */
export class FlowHarness {
  /** The element of the flow. */
  readonly element: HTMLElement;
  /** The services of the flow, as `injectFlowRuntime()` returns them. */
  readonly runtime: FlowRuntime;
  /** Feeds the input of the flow with single samples, for what the harnesses have no method for. */
  readonly driver: SampleDriver;
  private readonly application: ApplicationRef;

  private constructor({ injector, nativeElement }: DebugElement) {
    this.element = nativeElement as HTMLElement;
    this.runtime = runInInjectionContext(injector, injectFlowRuntime);
    this.driver = new SampleDriver(this.runtime, this.element);
    this.application = injector.get(ApplicationRef);
  }

  /**
   * Finds a flow and renders what is not rendered yet.
   *
   * @param fixture - the fixture of the component, or what else has a `debugElement`
   * @param id - the input `id` of the flow, when there are several
   * @throws when there is no such flow, or more than one and no id
   */
  static find(fixture: { readonly debugElement: DebugElement }, id?: string): FlowHarness {
    const { debugElement } = fixture;
    debugElement.injector.get(ApplicationRef).tick();
    const isFlow = ({ providerTokens }: DebugElement): boolean => providerTokens.includes(WlFlow);
    const elements = [...(isFlow(debugElement) ? [debugElement] : []), ...debugElement.queryAll(isFlow)];
    const flows = elements.map((element) => new FlowHarness(element));
    const ids = flows.map(({ runtime }) => runtime.options.get('id')());
    if (id === undefined && flows.length > 1) {
      throw new Error(`There are several flows: ${ids.join(', ')}. Say which one with its id.`);
    }
    const flow = id === undefined ? flows[0] : flows[ids.indexOf(id)];
    return found(flow, id === undefined ? 'flow in the fixture' : `flow "${id}"`, ids);
  }

  /** The ids of the nodes, in order. */
  nodeIds(): string[] {
    return [...this.runtime.nodes.ids()];
  }

  /** The nodes, in order. */
  nodes(): NodeHarness[] {
    return this.nodeIds().map((id) => new NodeHarness(this, id));
  }

  /**
   * One node. An error when the flow does not have it.
   *
   * @param id - its id
   */
  node(id: string): NodeHarness {
    const node = new NodeHarness(this, id);
    node.data();
    return node;
  }

  /** The ids of the edges, in order. */
  edgeIds(): string[] {
    return [...this.runtime.edges.ids()];
  }

  /** The edges, in order. */
  edges(): EdgeHarness[] {
    return this.edgeIds().map((id) => new EdgeHarness(this, id));
  }

  /**
   * One edge. An error when the flow does not have it.
   *
   * @param id - its id
   */
  edge(id: string): EdgeHarness {
    const edge = new EdgeHarness(this, id);
    edge.data();
    return edge;
  }

  /** What the flow shows. */
  viewport(): Viewport {
    return this.runtime.viewport.viewport();
  }

  /**
   * Drags from a source handle to a target handle, as `HandleHarness.connectTo()` does. In the loose
   * `connectionMode`, where a node has no such handle, its handle of the other type with that id is taken.
   *
   * @param connection - the nodes, and the ids of the handles where a node has several
   */
  async connect(connection: Pick<Connection, 'source' | 'target'> & Partial<Connection>): Promise<void> {
    const { source, target, sourceHandle, targetHandle } = connection;
    const end = this.endOf(target, 'target', targetHandle);
    await this.endOf(source, 'source', sourceHandle).connectTo(end);
  }

  /**
   * Drags the pane.
   *
   * @param delta - how far the content moves, in pixels of the screen
   */
  async pan(delta: XYPosition): Promise<void> {
    await act(this, (driver) => {
      driver.pan(delta);
    });
  }

  /**
   * Zooms with the wheel. `(moveEnd)` is emitted a moment later: `await flow.advance(150)`.
   *
   * @param factor - above 1 to zoom in
   * @param at - the point that stays where it is, in flow coordinates; the centre by default
   */
  async zoom(factor: number, at?: XYPosition): Promise<void> {
    await act(this, (driver) => {
      driver.zoom(factor, at && toContainer(this, at));
    });
  }

  /**
   * Draws a selection rectangle.
   *
   * @param from - one corner, in flow coordinates
   * @param to - the opposite corner
   */
  async marquee(from: XYPosition, to: XYPosition): Promise<void> {
    await act(this, (driver) => {
      driver.marquee(toContainer(this, from), toContainer(this, to));
    });
  }

  /**
   * Presses key combinations, one after the other. They go to the element with the focus, or to the flow.
   *
   * @param chords - as in `withKeymap()`: `'Delete'`, `'Mod+Shift+z'`
   */
  async press(...chords: readonly string[]): Promise<void> {
    await act(this, (driver) => {
      driver.press(...chords);
    });
  }

  /**
   * Lets time pass, and renders after every frame as a browser does. So a transition and the auto-pan of a drag
   * end where they would.
   *
   * @param milliseconds - how long
   * @throws when the flow has no `ManualClock`, which `provideWireloomTesting()` provides
   */
  async advance(milliseconds: number): Promise<void> {
    const { clock } = this.runtime;
    if (!(clock instanceof ManualClock)) {
      throw new Error('The clock of the flow is not a ManualClock. Add provideWireloomTesting() to the providers.');
    }
    const end = clock.now() + milliseconds;
    while (clock.now() < end) {
      const nextFrame = FRAME - (clock.now() % FRAME);
      clock.advance(Math.min(nextFrame, end - clock.now()));
      await this.settle();
    }
  }

  /**
   * Renders what the test has changed itself, through a signal, the driver or a service, and what the
   * application has done about it in a promise that was kept already.
   */
  async settle(): Promise<void> {
    this.application.tick();
    // The second one is for what the flow tells only when the code that called it is through.
    await Promise.resolve();
    await Promise.resolve();
    this.application.tick();
  }

  /** The handle a connection of `connect()` starts or ends at. */
  private endOf(nodeId: string, type: HandleType, id: string | null = null): HandleHarness {
    const node = this.node(nodeId);
    if (this.runtime.options.get('connectionMode')() !== 'loose') return node.handle(type, id);
    const other = type === 'source' ? 'target' : 'source';
    const handles = node.handles();
    const has = (wanted: HandleType): boolean =>
      handles.some((handle) => handle.type === wanted && (id === null || handle.id === id));
    return node.handle(!has(type) && has(other) ? other : type, id);
  }
}
