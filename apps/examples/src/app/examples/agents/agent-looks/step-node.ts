import { Component, computed } from '@angular/core';
import { Handle, injectNodeContext } from '@wireloom/core';

const icons: Readonly<Record<string, string>> = { cart: '🛒', card: '💳', box: '📦', truck: '🚚', warning: '⚠️' };

/** The names of the icons, for the description an agent reads. */
export const iconNames = Object.keys(icons);

/** A node of the application. An agent chooses the icon through `data`, and the colours through `style`. */
@Component({
  selector: 'app-step-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" />
    <span aria-hidden="true">{{ icon() }}</span> {{ node.data()['label'] }}
    <wl-handle type="source" position="right" />
  `,
  styles: `
    :host {
      display: block;
      padding: 10px 14px;
    }
  `,
})
export class StepNode {
  protected readonly node = injectNodeContext();
  protected readonly icon = computed(() => icons[String(this.node.data()['icon'])] ?? icons['box']);
}
