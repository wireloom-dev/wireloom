// What the stubs of WP-120 promise until it replaces them. WP-120 deletes this file.
import { Component, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DirectiveSources, EdgeLayer } from '../contracts';
import { WlFlow } from '../flow';
import { createFlowInjector, expectNotImplemented, fake, render } from '../testing-internal';
import { EDGE_CONTEXT, EDGE_LAYER, FLOW_OVERRIDES } from '../tokens';
import type { EdgeContext, EdgeDirectiveInputs } from '../types';
import { createEdgeContext } from './edge-context';
import { WlEdge, WlEdgeLayer, injectEdgeContext } from './index';

@Component({
  imports: [WlEdge, WlEdgeLayer, WlFlow],
  template: `
    <div wlFlow>
      <svg wlEdgeLayer>
        <g wlEdge id="e" source="a" target="b" [(selected)]="selected" animated #edge="wlEdge">
          <path [attr.d]="edge.path()" />
          <text [attr.x]="edge.labelPosition().x">{{ edge.endpoints() === undefined }}</text>
        </g>
      </svg>
    </div>
  `,
})
class Page {
  readonly selected = signal(false);
}

describe('wlEdge', () => {
  it('defines an edge from its inputs and writes the selection back', async () => {
    const defined: EdgeDirectiveInputs[] = [];
    const sources = fake(DirectiveSources, { defineEdge: (edge: EdgeDirectiveInputs) => defined.push(edge) });
    const { component, element } = await render(Page, [
      { provide: FLOW_OVERRIDES, useValue: [{ provide: DirectiveSources, useValue: sources }] },
    ]);
    const [edge] = defined;
    expect([edge?.id(), edge?.source(), edge?.target(), edge?.animated()]).toEqual(['e', 'a', 'b', true]);
    edge?.selected.set(true);
    expect(component.selected()).toBe(true);
    expect(element('text').textContent).toBe('true');
  });

  it('has no context yet', () => {
    const context = {} as EdgeContext;
    const injector = createFlowInjector({ provide: EDGE_CONTEXT, useValue: context });
    expect(runInInjectionContext(injector, () => injectEdgeContext())).toBe(context);
    expectNotImplemented('WP-120', [() => createEdgeContext(signal('e'))]);
  });
});

describe('the edge layer', () => {
  it('is SVG unless a renderer is provided', () => {
    const layer = createFlowInjector().get(EdgeLayer);
    expect(layer.draws({ id: 'e', source: 'a', target: 'b' })).toBe(false);
    expect(layer.create(document.createElement('canvas'))).toBeNull();
    TestBed.resetTestingModule();
    const canvas = fake(EdgeLayer);
    TestBed.configureTestingModule({ providers: [{ provide: EDGE_LAYER, useValue: canvas }] });
    expect(createFlowInjector().get(EdgeLayer)).toBe(canvas);
  });
});
