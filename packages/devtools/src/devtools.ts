import {
  Component,
  Injector,
  ViewContainerRef,
  ViewEncapsulation,
  afterNextRender,
  inject,
  model,
  viewChild,
} from '@angular/core';
import { mountPanel } from './panel/mount-panel';
import { DEVTOOLS } from './provide-devtools';

/** Set by Angular: `false` in a production build, where everything behind it is left out. */
declare const ngDevMode: unknown;

/**
 * The developer tools of a flow: its nodes, edges and viewport, a log of the transactions, what the input decides,
 * the commands with their keys, and how much is written in each frame.
 *
 * Put it where `injectFlow()` works: inside the flow, for example in a `<wl-panel>`, or beside it in a
 * `<wl-flow-provider>` or a component with `provideFlow()`. It is a button until it is opened, and records only
 * while it is open.
 *
 * It is there in development. In a production build it is an empty element, unless `provideDevtools()` is there too.
 * On the server it renders nothing.
 *
 * @example
 * ```html
 * <wire-loom [(nodes)]="nodes" [(edges)]="edges">
 *   <wl-panel position="top-right"><wl-devtools /></wl-panel>
 * </wire-loom>
 * ```
 */
@Component({
  selector: 'wl-devtools',
  // Always a view container. An element is one only once somebody reads the query, which the server never does, and the
  // hydration would find a container the server has said nothing about.
  template: '<ng-template #place />',
  encapsulation: ViewEncapsulation.None,
})
export class Devtools {
  /**
   * Whether the panel is open.
   *
   * @default false
   */
  readonly open = model(false);

  private readonly place = viewChild.required('place', { read: ViewContainerRef });

  constructor() {
    const mount = inject(DEVTOOLS, { optional: true }) ?? (ngDevMode ? mountPanel : null);
    if (!mount) return;
    const injector = inject(Injector);
    // After the hydration, and never on the server.
    afterNextRender(
      () => {
        mount(this.place(), this.open);
      },
      { injector },
    );
  }
}
