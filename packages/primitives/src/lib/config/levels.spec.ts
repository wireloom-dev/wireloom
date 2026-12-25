// What `provideWireloom()` registers reaches a flow from a route and from the flow's own element (US-120-09,
// US-150-11, US-195-01). The application and the component level are tested where the feature is.
import { Component, Directive, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { EdgePathFn } from '@wireloom/kernel';
import { injectFlowTools, withAgentTools } from '@wireloom/primitives/agent-tools';
import { FlowAnnouncer } from '../contracts';
import { WlEdge, WlEdgeLayer } from '../edge';
import { WlFlow } from '../flow';
import { WlHandle } from '../handle';
import { WlNode } from '../node';
import { provideWireloom, withEdgePaths, withMessages } from './index';

const at =
  (name: string): EdgePathFn =>
  () => [name, 0, 0, 0, 0];

@Component({ selector: 'app-tool-names', template: '{{ names() }}' })
class ToolNames {
  private readonly tools = injectFlowTools();
  protected names(): string {
    return this.tools
      .tools()
      .map(({ name }) => name)
      .join(' ');
  }
}

@Component({ selector: 'app-said', template: '{{ text() }}' })
class Said {
  private readonly announcer = inject(FlowAnnouncer);
  protected text(): string {
    return this.announcer.messages()['minimap.ariaLabel'];
  }
}

/** Registers on the element of one flow. */
@Directive({
  selector: '[appOwnTypes]',
  providers: [
    provideWireloom(
      withEdgePaths({ own: at('own-path'), both: at('flow-path') }),
      withAgentTools({ expose: ['graph.describe'], prefix: 'flow_' }),
    ),
  ],
})
class OwnTypes {}

const imports = [OwnTypes, Said, ToolNames, WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode];

async function open(component: typeof RoutePage | typeof FlowPage, providers: ReturnType<typeof provideWireloom>[]) {
  TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'board', component, providers }])] });
  const harness = await RouterTestingHarness.create('/board');
  await harness.fixture.whenStable();
  const root = harness.routeNativeElement;
  if (!root) throw new Error('The route rendered nothing.');
  return {
    paths: () => [...root.querySelectorAll('path')].map((path) => path.getAttribute('d')),
    tools: () => [...root.querySelectorAll('app-tool-names')].map((element) => element.textContent),
    said: () => [...root.querySelectorAll('app-said')].map((element) => element.textContent),
  };
}

@Component({
  imports,
  template: `
    <div wlFlow>
      <app-tool-names />
      <app-said />
      <svg wlEdgeLayer>
        <g wlEdge id="routed" source="a" target="b" type="routed" #edge="wlEdge"><path [attr.d]="edge.path()" /></g>
      </svg>
      <i wlNode id="a" width="100" height="40"><b wlHandle type="source" position="right"></b></i>
      <i wlNode id="b" width="100" height="40"><b wlHandle type="target" position="left"></b></i>
    </div>
  `,
})
class RoutePage {}

@Component({
  imports,
  template: `
    <div wlFlow appOwnTypes>
      <app-tool-names />
      <app-said />
      <svg wlEdgeLayer>
        <g wlEdge id="own" source="a" target="b" type="own" #first="wlEdge"><path [attr.d]="first.path()" /></g>
      </svg>
      <i wlNode id="a" width="100" height="40"><b wlHandle type="source" position="right"></b></i>
      <i wlNode id="b" width="100" height="40"><b wlHandle type="target" position="left"></b></i>
    </div>
    <div wlFlow>
      <app-tool-names />
      <app-said />
      <svg wlEdgeLayer>
        <g wlEdge id="own" source="a" target="b" type="own" #second="wlEdge"><path [attr.d]="second.path()" /></g>
      </svg>
      <i wlNode id="a" width="100" height="40"><b wlHandle type="source" position="right"></b></i>
      <i wlNode id="b" width="100" height="40"><b wlHandle type="target" position="left"></b></i>
    </div>
    <div wlFlow appOwnTypes>
      <app-tool-names />
      <app-said />
      <svg wlEdgeLayer>
        <g wlEdge id="both" source="a" target="b" type="both" #third="wlEdge"><path [attr.d]="third.path()" /></g>
      </svg>
      <i wlNode id="a" width="100" height="40"><b wlHandle type="source" position="right"></b></i>
      <i wlNode id="b" width="100" height="40"><b wlHandle type="target" position="left"></b></i>
    </div>
  `,
})
class FlowPage {}

describe('the levels of provideWireloom()', () => {
  it('a route gives its flows edge types, messages and agent tools', async () => {
    const page = await open(RoutePage, [
      provideWireloom(
        withEdgePaths({ routed: at('route-path') }),
        withAgentTools({ expose: ['graph.describe'], prefix: 'route_' }),
        withMessages({ 'minimap.ariaLabel': 'Karte' }),
      ),
    ]);
    expect(page.said()).toEqual(['Karte']);
    expect(page.paths()).toEqual(['route-path']);
    expect(page.tools()).toEqual(['route_graph_describe']);
  });

  it('one flow has its own, which the flow beside it does not see, and it wins over the route', async () => {
    const page = await open(FlowPage, [provideWireloom(withEdgePaths({ both: at('route-path') }))]);
    const [own, other, both] = page.paths();
    expect([own, both]).toEqual(['own-path', 'flow-path']);
    // An unknown type is drawn like the default one.
    expect(other).toMatch(/^M/);
    expect(page.tools()).toEqual(['flow_graph_describe', '', 'flow_graph_describe']);
  });
});
