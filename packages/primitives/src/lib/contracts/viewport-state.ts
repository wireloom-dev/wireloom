import type { Signal } from '@angular/core';
import type {
  Dimensions,
  FitBoundsOptions,
  Rect,
  SetCenterOptions,
  Viewport,
  ViewportHelperFunctionOptions,
  XYPosition,
} from '@wireloom/kernel';
import type { ScreenToFlowOptions, Unregister } from '../types';

/** The viewport of the application, for `[(viewport)]`. */
export interface ViewportSource {
  /** The viewport that is bound, or `undefined`. */
  readonly value: Signal<Viewport | undefined>;
  /**
   * Writes the viewport back. For a `controlled` flow with a bound viewport it is a proposal: the flow
   * goes on showing what is bound.
   *
   * @param next - the new viewport
   */
  write(next: Viewport): void;
}

/** A movement of the viewport by a gesture, from the first change to the last. */
export interface ViewportMovement {
  /**
   * Shows a viewport now.
   *
   * @param viewport - the new viewport, already within the limits
   * @param event - the native event behind it
   */
  update(viewport: Viewport, event: MouseEvent | null): void;
  /**
   * Ends the movement.
   *
   * @param event - the native event behind it
   */
  end(event: MouseEvent | null): void;
}

/**
 * The viewport and the size of the container.
 *
 * - **Invariant.** The viewport is one immutable value. Users stay within `minZoom`, `maxZoom` and
 *   `translateExtent`; a program may leave them, as upstream. Any new movement ends a transition
 *   that runs, and its promise resolves with `false`.
 * - **Updates.** Synchronous. The transform is written to the viewport element in the same call, so
 *   a drag never lags a frame behind. Transitions step on the `FlowClock`.
 * - **Server.** The viewport of the first render. A transition jumps to its end.
 */
export abstract class ViewportState {
  /** The viewport. */
  abstract readonly viewport: Signal<Viewport>;
  /** The size of the container in pixels, 0 by 0 until it is known. */
  abstract readonly size: Signal<Dimensions>;
  /** Whether the viewport is ready: the container has a size and the first fit is done. */
  abstract readonly initialized: Signal<boolean>;

  /**
   * Sets the viewport.
   *
   * @param viewport - the new viewport
   * @param options - the transition
   * @returns whether the transition ran to its end
   */
  abstract setViewport(
    viewport: Viewport,
    options?: ViewportHelperFunctionOptions & {
      /** The point of the container the transition is centred on; its centre by default. */
      readonly point?: Readonly<XYPosition>;
      /** The native event behind it. */
      readonly event?: MouseEvent;
    },
  ): Promise<boolean>;
  /**
   * Zooms by a factor around the centre, within the limits.
   *
   * @param factor - above 1 to zoom in
   * @param options - the transition
   * @returns whether the transition ran to its end
   */
  abstract zoomBy(factor: number, options?: ViewportHelperFunctionOptions): Promise<boolean>;
  /**
   * Zooms to a level around the centre, within the limits.
   *
   * @param zoom - the level
   * @param options - the transition
   * @returns whether the transition ran to its end
   */
  abstract zoomTo(zoom: number, options?: ViewportHelperFunctionOptions): Promise<boolean>;
  /**
   * Shows a point in the centre.
   *
   * @param x - the point in flow coordinates
   * @param y - the point in flow coordinates
   * @param options - the zoom level and the transition
   * @returns whether the transition ran to its end
   */
  abstract setCenter(x: number, y: number, options?: SetCenterOptions): Promise<boolean>;
  /**
   * Shows a rectangle.
   *
   * @param bounds - the rectangle in flow coordinates
   * @param options - the padding and the transition
   * @returns whether the transition ran to its end
   */
  abstract fitBounds(bounds: Rect, options?: FitBoundsOptions): Promise<boolean>;
  /**
   * Moves the viewport now, within the limits. The auto-pan of a gesture calls it each frame.
   *
   * @param delta - screen pixels
   * @returns how far it moved, in screen pixels; 0 at the limit
   */
  abstract panBy(delta: Readonly<XYPosition>): XYPosition;
  /**
   * Starts a movement by a gesture. It feeds `(moveStart)`, `(move)` and `(moveEnd)`.
   *
   * @param event - the native event behind it
   * @param viewport - what the start shows already; its `(moveStart)` stands for the first `(move)`
   */
  abstract beginMovement(event: MouseEvent | null, viewport?: Viewport): ViewportMovement;
  /** Ends the transition that runs, where it is. */
  abstract stop(): void;

  /**
   * Turns a point of the browser window into flow coordinates.
   *
   * @param position - `clientX` and `clientY` of an event
   * @param options - the grid
   */
  abstract screenToFlowPosition(position: Readonly<XYPosition>, options?: ScreenToFlowOptions): XYPosition;
  /**
   * Turns flow coordinates into a point of the browser window.
   *
   * @param position - a point in the flow
   */
  abstract flowToScreenPosition(position: Readonly<XYPosition>): XYPosition;

  /**
   * Takes over the size of the container. For the `FlowMeasurer` only.
   *
   * @param size - the size in pixels
   */
  abstract setSize(size: Dimensions): void;
  /** The first fit is done, or there is none to do. For the `FitViewController` only. */
  abstract markInitialized(): void;
  /**
   * Names the element that shows the viewport. For `wlViewport` only.
   *
   * @param element - the element whose transform is written
   */
  abstract attachElement(element: HTMLElement): Unregister;
  /**
   * Follows a viewport of the application and writes changes back to it.
   *
   * @param source - the viewport and how to write it
   */
  abstract connect(source: ViewportSource): Unregister;
}
