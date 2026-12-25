// The server has no container to measure: the size is the one of the inputs of the flow (US-105-03).
import { Component, inject } from '@angular/core';
import { ViewportState } from '../contracts';
import { WlFlow } from '../flow';
import { renderOnServer } from '../testing-internal';

@Component({ selector: 'app-size', template: '{{ size() }}' })
class Size {
  private readonly viewport = inject(ViewportState);
  protected size(): string {
    const { width, height } = this.viewport.size();
    return `${String(width)}x${String(height)}`;
  }
}

describe('the size of the container on the server', () => {
  it('is the one of the width and height inputs of the flow', async () => {
    @Component({
      selector: 'app-served',
      imports: [Size, WlFlow],
      template: '<div wlFlow [width]="800" [height]="600"><app-size /></div>',
    })
    class Served {}
    expect(await renderOnServer(Served)).toMatch(/<app-size[^>]*>800x600<\/app-size>/);
  });
});
