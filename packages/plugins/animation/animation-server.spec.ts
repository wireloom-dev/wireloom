import { Component, ViewEncapsulation, signal, type ApplicationRef } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom, provideFlow, type Edge, type Node } from '@wireloom/core';
import { AnimatedEdge, injectNodeAnimation } from './public-api';

/** What the render of the server has found out. */
const seen: { arrived?: Promise<boolean> } = {};

@Component({
  selector: 'app-root',
  imports: [Wireloom],
  providers: [provideFlow()],
  template: `<wire-loom [nodes]="nodes()" [edges]="edges()" [edgeTypes]="edgeTypes" width="800" height="600" />`,
  encapsulation: ViewEncapsulation.None,
})
class Served {
  readonly edgeTypes = { animated: AnimatedEdge };
  readonly nodes = signal<Node[]>(
    ['a', 'b'].map((id, index) => ({
      id,
      position: { x: 0, y: index * 200 },
      width: 150,
      height: 40,
      handles: [
        { type: 'source', position: 'bottom', x: 75, y: 40 },
        { type: 'target', position: 'top', x: 75, y: 0 },
      ],
      data: {},
    })),
  );
  readonly edges = signal<Edge[]>([
    { id: 'ab', source: 'a', target: 'b', type: 'animated', data: { shape: 'straight' } },
  ]);

  constructor() {
    const animation = injectNodeAnimation();
    seen.arrived = animation.animateNodes([{ id: 'a', position: { x: 99, y: 0 } }]);
  }
}

// The server render replaces the global `Node` of the page.
const BrowserNode = globalThis.Node;
afterAll(() => {
  globalThis.Node = BrowserNode;
});

describe('on a server', () => {
  it('moves nothing, and renders the marker in the middle of its edge', async () => {
    const bootstrap = (context: BootstrapContext): Promise<ApplicationRef> =>
      bootstrapApplication(Served, { providers: [provideServerRendering()] }, context);
    const html = await renderApplication(bootstrap, { document: '<app-root></app-root>', url: '/' });
    await expect(seen.arrived).resolves.toBe(false);
    expect(html).toContain('wl-animated-edge__marker');
    // From 40 down to 200.
    expect(html).toMatch(/transform="translate\(75\.5 120\.5\) rotate\(90\)"/);
    expect(html).not.toContain('translate(99');
  });
});
