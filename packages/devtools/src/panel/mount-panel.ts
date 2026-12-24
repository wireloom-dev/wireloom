import { inputBinding, type ViewContainerRef, type WritableSignal } from '@angular/core';
import { DevtoolsPanel } from './devtools-panel';

/**
 * Shows the panel. It is apart from the component `Devtools`, so that a production build can leave it out.
 *
 * @param container - where it goes
 * @param open - whether it is open, which the panel changes
 */
export function mountPanel(container: ViewContainerRef, open: WritableSignal<boolean>): void {
  container.createComponent(DevtoolsPanel, { bindings: [inputBinding('open', () => open)] });
}
