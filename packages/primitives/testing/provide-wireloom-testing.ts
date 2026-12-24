import { inject, type Provider } from '@angular/core';
import type { Dimensions, Node, XYPosition } from '@wireloom/kernel';
import {
  FLOW_CLOCK,
  FLOW_OVERRIDES,
  FlowMeasurer,
  ID_FACTORY,
  ManualClock,
  ViewportState,
  provideFlowBehavior,
  type IdFactory,
} from '@wireloom/primitives';
import { TestingMeasurer, type HandleToPlace } from './testing-measurer';

/**
 * What `provideWireloomTesting()` says instead of a layout engine, and what time does.
 *
 * @example
 * ```ts
 * const options: WireloomTestingOptions = { nodeSize: { width: 200, height: 80 }, animate: true };
 * ```
 */
export interface WireloomTestingOptions {
  /**
   * The size of a node without a `width` and `height`, for all nodes or for each.
   *
   * @default `{ width: 150, height: 40 }`
   */
  readonly nodeSize?: Dimensions | ((node: Node) => Dimensions);
  /**
   * The size of the container of a flow without the inputs `width` and `height`.
   *
   * @default `{ width: 800, height: 600 }`
   */
  readonly containerSize?: Dimensions;
  /**
   * Where the centre of a handle is, from the top left corner of its node. `undefined` leaves the handle on
   * the side it names, where all handles of one side are spread evenly.
   */
  readonly handlePosition?: (handle: HandleToPlace) => XYPosition | undefined;
  /**
   * The clock of the flows, to move it by hand. `FlowHarness.advance()` moves it as well.
   *
   * @default a new `ManualClock` for each test
   */
  readonly clock?: ManualClock;
  /**
   * Whether transitions of the viewport take their time on the clock. Without it they jump to their end.
   *
   * @default `false`
   */
  readonly animate?: boolean;
}

/** Without it a transition is a plain change, as on the server. */
function jump(): void {
  const viewport = inject(ViewportState);
  const setViewport = viewport.setViewport.bind(viewport);
  const zoomBy = viewport.zoomBy.bind(viewport);
  const zoomTo = viewport.zoomTo.bind(viewport);
  const setCenter = viewport.setCenter.bind(viewport);
  const fitBounds = viewport.fitBounds.bind(viewport);
  const now = { duration: 0 };
  viewport.setViewport = (to, options) => setViewport(to, { ...options, ...now });
  viewport.zoomBy = (factor, options) => zoomBy(factor, { ...options, ...now });
  viewport.zoomTo = (zoom, options) => zoomTo(zoom, { ...options, ...now });
  viewport.setCenter = (x, y, options) => setCenter(x, y, { ...options, ...now });
  viewport.fitBounds = (bounds, options) => fitBounds(bounds, { ...options, ...now });
}

function countIds(): IdFactory {
  const counts = { node: 0, edge: 0 };
  return (kind) => `test-${kind}-${(counts[kind] += 1).toString()}`;
}

/**
 * Makes flows repeatable in tests, with and without a browser: ids count up (`test-edge-1`), transitions
 * jump, time stands still until the test moves it, and sizes come from the options, so that edges have ends
 * under jsdom. The sizes are there when the first render is done.
 *
 * It takes the places of `withIdFactory()`, `withClock()` and `FLOW_OVERRIDES` at the injector it is given to.
 *
 * @param options - sizes, places and time
 *
 * @example
 * ```ts
 * TestBed.configureTestingModule({
 *   providers: [provideWireloomTesting({ nodeSize: ({ type }) => ({ width: type === 'wide' ? 300 : 150, height: 40 }) })],
 * });
 * ```
 */
export function provideWireloomTesting(options: WireloomTestingOptions = {}): Provider[] {
  const sizes = {
    container: options.containerSize ?? { width: 800, height: 600 },
    node: options.nodeSize ?? { width: 150, height: 40 },
    handle: options.handlePosition,
  };
  return [
    // Made by the injector, so that nothing is shared by two tests.
    { provide: FLOW_CLOCK, useFactory: () => options.clock ?? new ManualClock() },
    { provide: ID_FACTORY, useFactory: countIds },
    {
      provide: FLOW_OVERRIDES,
      useValue: [{ provide: FlowMeasurer, useFactory: () => new TestingMeasurer(sizes) }] satisfies Provider[],
    },
    ...(options.animate ? [] : provideFlowBehavior(jump)),
  ];
}
