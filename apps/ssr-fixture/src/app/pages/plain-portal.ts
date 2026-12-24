import { Component, signal } from '@angular/core';
import { ViewportPortal, Wireloom } from '@wireloom/core';
import { box, frame } from '../graph';

/** Content in another layer on a page on which nothing listens to an event, so Angular has none to replay. */
@Component({
  selector: 'app-plain-portal',
  imports: [ViewportPortal, Wireloom],
  template: `
    <div class="frame">
      <wire-loom [(nodes)]="nodes" [width]="frame.width" [height]="frame.height" fitView>
        <wl-viewport-portal><i class="front">In front of the nodes</i></wl-viewport-portal>
      </wire-loom>
    </div>
  `,
})
export class PlainPortal {
  protected readonly frame = frame;
  protected readonly nodes = signal([box('a', 0, 0), box('b', 260, 120)]);
}
