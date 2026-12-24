import { isPlatformBrowser } from '@angular/common';
import {
  DOCUMENT,
  DestroyRef,
  Directive,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  input,
  numberAttribute,
} from '@angular/core';
import { injectFlowRuntime } from '@wireloom/primitives';
import { MarkerTickers } from './animations';
import { MarkerTicker, fractionAt } from './marker-ticker';
import { trackOf, transformAt } from './track';

/**
 * Moves an SVG element along a path, again and again, turned into the direction of the path. For the markers of
 * your own edge types; `AnimatedEdge` is made with it.
 *
 * It writes the `transform` of the element, which is centred on the origin. All markers of a flow move on one
 * frame of the `FlowClock`, markers with the same duration side by side, and paths that are out of view do not
 * move. With `prefers-reduced-motion`, and on the server, the element stands in the middle of the path.
 *
 * The path may use the commands `M`, `L`, `Q` and `C` with absolute coordinates, as the built-in path functions do.
 *
 * @example
 * ```html
 * <svg:circle r="4" [wlAlongPath]="path()" [wlAlongDuration]="1500" />
 * ```
 */
@Directive({ selector: '[wlAlongPath]', host: { '[attr.transform]': 'transform()' } })
export class WlAlongPath {
  /** The path, as the `d` attribute of an SVG path. */
  readonly wlAlongPath = input.required<string>();

  /**
   * Milliseconds from the start of the path to its end; 0 to stand still in the middle.
   *
   * @default 2000
   */
  readonly wlAlongDuration = input(2000, {
    transform: (value: number | undefined) => numberAttribute(value, 2000),
  });

  private readonly track = computed(() => trackOf(this.wlAlongPath()));
  private readonly ticker: MarkerTicker | undefined;

  /**
   * Where the element is when it is rendered: when it is new, and when its path changes. The frames write the
   * attribute themselves.
   */
  protected readonly transform = computed(() => {
    const duration = this.wlAlongDuration();
    const moving = this.ticker && !this.ticker.reducedMotion();
    return transformAt(this.track(), moving ? fractionAt(this.ticker.now(), duration) : 0.5);
  });

  constructor() {
    const runtime = injectFlowRuntime();
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    const view = inject(DOCUMENT).defaultView;
    const tickers = inject(MarkerTickers);
    const { value, release } = tickers.take(runtime.commands, () => new MarkerTicker(runtime, view, tickers.injector));
    this.ticker = value;
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    let remove: (() => void) | undefined;
    afterNextRender({
      write: () => {
        remove = value.add({ element, track: this.track, duration: this.wlAlongDuration });
      },
    });
    inject(DestroyRef).onDestroy(() => {
      remove?.();
      release();
    });
  }
}
