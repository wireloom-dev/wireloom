// The headless edges in a real browser, with nothing but primitives.css.
import { Component, ViewEncapsulation, inject } from '@angular/core';
import { ElementRegistry, InputPipeline } from '../contracts';
import { WlFlow } from '../flow';
import { WlPane } from '../pane';
import { FlowProvider } from '../scope/flow-provider';
import { render, testNode } from '../testing-internal';
import { ENTITY_ORIGIN } from '../tokens';
import { WlViewport } from '../viewport';
import { WlEdge, WlEdgeLayer } from './index';

@Component({
  selector: 'app-styles',
  template: '',
  styleUrl: '../../../styles/primitives.css',
  encapsulation: ViewEncapsulation.None,
})
class Styles {}

@Component({
  selector: 'g[appEdge]',
  hostDirectives: [{ directive: WlEdge, inputs: ['id'] }],
  providers: [{ provide: ENTITY_ORIGIN, useValue: 'array' }],
  template: `<svg:path [attr.d]="edge.path()" stroke="black" stroke-width="6" fill="none" />`,
})
class Line {
  protected readonly edge = inject(WlEdge);
}

let services: { input: InputPipeline; elements: ElementRegistry };
@Component({ selector: 'app-probe', template: '' })
class Probe {
  constructor() {
    services = { input: inject(InputPipeline), elements: inject(ElementRegistry) };
  }
}

@Component({
  imports: [FlowProvider, Line, Probe, Styles, WlEdgeLayer, WlFlow, WlPane, WlViewport],
  template: `
    <app-styles />
    <div style="width: 600px; height: 400px">
      <wl-flow-provider [initialNodes]="nodes" [initialEdges]="edges">
        <div wlFlow>
          <app-probe />
          <div wlPane>
            <div wlViewport>
              <svg wlEdgeLayer><g appEdge id="ab"></g></svg>
            </div>
          </div>
        </div>
      </wl-flow-provider>
    </div>
  `,
})
class Page {
  protected readonly nodes = [testNode('a', 0, 0), testNode('b', 0, 300)];
  protected readonly edges = [{ id: 'ab', source: 'a', target: 'b', type: 'straight' }];
}

describe('a headless page', () => {
  it('shows its edges where they run, and the pointer finds them', async () => {
    const { element } = await render(Page);
    const flow = element('[wlFlow]').getBoundingClientRect();
    const line = element('path').getBoundingClientRect();
    expect([line.left - flow.left + line.width / 2, line.top - flow.top, line.height]).toEqual([50, 40, 260]);
    expect(services.elements.elementOf('edge', 'ab')).toBe(element('g'));
    const at = (x: number, y: number) => services.input.hitTest({ x: flow.left + x, y: flow.top + y });
    expect(at(52, 150)).toMatchObject({ part: { kind: 'edge', id: 'ab' }, noPan: true });
    expect(at(60, 150).owner).toBeNull();
  });
});
