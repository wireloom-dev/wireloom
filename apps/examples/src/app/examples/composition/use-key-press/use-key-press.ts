import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, injectKeyPress, type Node } from '@wireloom/core';

/**
 * The hook `useKeyPress()` is `injectKeyPress()`, a signal that is `true` while the key or the combination is
 * held. It needs no flow, and a component inside or beside one uses it the same way.
 */
@Component({
  selector: 'app-composition-use-key-press',
  imports: [Panel, Wireloom],
  template: `
    <div class="composition">
      <wire-loom [(nodes)]="nodes">
        <wl-panel position="top-left" class="sheet">
          <p>Hold Meta, Shift or Shift and A.</p>
          <ul aria-live="polite">
            <li>
              Meta: <output>{{ meta() ? 'pressed' : 'released' }}</output>
            </li>
            <li>
              Shift: <output>{{ shift() ? 'pressed' : 'released' }}</output>
            </li>
            <li>
              Shift+a: <output>{{ combination() ? 'pressed' : 'released' }}</output>
            </li>
          </ul>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class UseKeyPress {
  protected readonly nodes = signal<Node[]>([{ id: '1', data: { label: 'Node 1' }, position: { x: 250, y: 100 } }]);
  protected readonly meta = injectKeyPress('Meta');
  protected readonly shift = injectKeyPress('Shift');
  protected readonly combination = injectKeyPress('Shift+a');
}
