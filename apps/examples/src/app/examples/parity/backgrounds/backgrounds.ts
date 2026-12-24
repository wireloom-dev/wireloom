import { Component, signal } from '@angular/core';
import { Wireloom, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';

const node: Node = { id: '1', data: { label: 'Node 1' }, position: { x: 50, y: 50 } };

/** Port of upstream's `Backgrounds`: four flows side by side, the last one with two patterns. */
@Component({
  selector: 'app-backgrounds',
  imports: [Background, Wireloom],
  template: `
    <div class="flows">
      <wire-loom id="flow-a" [(nodes)]="a">
        <wl-background id="0" variant="dots" />
      </wire-loom>
      <wire-loom id="flow-b" [(nodes)]="b">
        <wl-background id="0" variant="lines" [gap]="[50, 50]" />
      </wire-loom>
      <wire-loom id="flow-c" [(nodes)]="c">
        <wl-background id="0" variant="cross" [gap]="[100, 50]" />
      </wire-loom>
      <wire-loom id="flow-d" [(nodes)]="d">
        <wl-background id="0" variant="lines" [gap]="10" />
        <wl-background id="1" variant="lines" [gap]="100" [offset]="2" color="#ccc" />
      </wire-loom>
    </div>
  `,
  styles: `
    .flows {
      display: flex;
      height: 100%;
    }
    wire-loom {
      border-right: 1px solid #ddd;
    }
  `,
})
export default class Backgrounds {
  protected readonly a = signal([node]);
  protected readonly b = signal([node]);
  protected readonly c = signal([node]);
  protected readonly d = signal([node]);
}
