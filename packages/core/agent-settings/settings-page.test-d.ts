import { Component, ViewEncapsulation, inject, signal, type Provider } from '@angular/core';
import { By } from '@angular/platform-browser';
import { Wireloom, provideWireloom, type DefaultEdgeOptions, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import type { FlowToolResult } from '@wireloom/kernel';
import { FlowOptions, type FlowOptionName, type WireloomFeature } from '@wireloom/primitives';
import { injectFlowTools, withAgentTools, type AgentToolOptions } from '@wireloom/primitives/agent-tools';
import { provideWireloomTesting } from '@wireloom/primitives/testing';
import { render, testNode } from '../../primitives/src/lib/testing-internal';
import { injectAgentSettings, withAgentSettings } from './public-api';

/** What an application has inside its flow. */
@Component({ selector: 'app-inside', template: '' })
export class Inside {
  readonly tools = injectFlowTools();
  readonly canvas = injectAgentSettings();
  readonly options = inject(FlowOptions);
}

@Component({
  selector: 'app-page',
  encapsulation: ViewEncapsulation.None,
  imports: [Background, Controls, Inside, MiniMap, Wireloom],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [minZoom]="0.2"
      [nodesDraggable]="draggable()"
      [defaultEdgeOptions]="edgeOptions()"
    >
      @if (parts()) {
        <wl-background id="fine" gap="10" color="gray" />
        <wl-background id="coarse" variant="lines" gap="100" />
        <wl-minimap [nodeColor]="nodeColor" />
        <wl-controls />
      }
      <app-inside />
    </wire-loom>
  `,
})
export class Page {
  readonly nodes = signal<Node[]>([testNode('a', 0, 0), testNode('b', 300, 200)]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
  readonly parts = signal(false);
  readonly draggable = signal<boolean | undefined>(undefined);
  readonly edgeOptions = signal<DefaultEdgeOptions>({ deletable: false, style: { stroke: 'red', strokeWidth: 3 } });
  protected readonly nodeColor = (): string => 'pink';
}

/** A page with a flow, whose agent may set it up. */
export async function openPage(
  parts: boolean,
  options: AgentToolOptions = {},
  providers: Provider[] = [],
  ...features: WireloomFeature[]
) {
  const page = await render(Page, [
    provideWireloomTesting(),
    provideWireloom(withAgentTools(options), withAgentSettings(), ...features),
    ...providers,
  ]);
  page.component.parts.set(parts);
  await page.fixture.whenStable();
  const inside = page.fixture.debugElement.query(By.directive(Inside)).componentInstance as Inside;
  const call = async (name: string, input?: unknown): Promise<FlowToolResult> => {
    const answer = await inside.tools.call(name, input);
    expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
    await page.fixture.whenStable();
    return answer;
  };
  const result = async (name: string, input?: unknown): Promise<Record<string, unknown>> => {
    const answer = await call(name, input);
    if (!answer.ok) throw new Error(JSON.stringify(answer.error));
    return answer.result as Record<string, unknown>;
  };
  return {
    ...page,
    canvas: inside.canvas,
    tools: inside.tools,
    call,
    set: (input: unknown) => result('flow_setSettings', input),
    get: () => result('flow_getSettings'),
    option: (name: FlowOptionName): unknown => inside.options.get(name)(),
    options: inside.options,
    all: (selector: string): HTMLElement[] => [...page.host.querySelectorAll<HTMLElement>(selector)],
  };
}
