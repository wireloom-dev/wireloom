import { InjectionToken, type Provider, type ViewContainerRef, type WritableSignal } from '@angular/core';
import { mountPanel } from './panel/mount-panel';

/** Shows the panel. */
export type MountDevtools = (container: ViewContainerRef, open: WritableSignal<boolean>) => void;

/** Brings the panel along in a production build. In development nobody has to. */
export const DEVTOOLS: InjectionToken<MountDevtools> = new InjectionToken<MountDevtools>('wireloom devtools');

/**
 * Keeps the developer tools in a production build. Without it `<wl-devtools>` is an empty element there, and the
 * panel is not part of the build.
 *
 * Give it to the application, a route or a component around the flow.
 *
 * @example
 * ```ts
 * @Component({
 *   imports: [Devtools, Wireloom],
 *   providers: [provideDevtools()],
 *   template: '<wire-loom [(nodes)]="nodes"><wl-devtools /></wire-loom>',
 * })
 * class SupportView {}
 * ```
 */
export function provideDevtools(): Provider[] {
  return [{ provide: DEVTOOLS, useValue: mountPanel }];
}
