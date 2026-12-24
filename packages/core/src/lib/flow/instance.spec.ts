import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Edge, Node } from '@wireloom/kernel';
import { injectFlow, provideFlow, type WireloomInstance } from '@wireloom/primitives';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { Panel } from '../panel';
import { Wireloom } from './wireloom';

@Component({ selector: 'app-tool', template: '' })
class Tool {
  readonly flow = injectFlow();
}

@Component({
  imports: [Panel, Tool, Wireloom],
  providers: [provideFlow()],
  template: `
    <wire-loom #flow="wireloom" [nodes]="nodes" [edges]="edges" (init)="heard.push($event)">
      <wl-panel position="top-left"><app-tool /></wl-panel>
    </wire-loom>
  `,
})
class Editor {
  readonly nodes: Node[] = [{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'a' } }];
  readonly edges: Edge[] = [];
  readonly heard: WireloomInstance[] = [];
  readonly flow = injectFlow();
  readonly kit = viewChild.required<Wireloom>('flow');
  readonly tool = viewChild.required(Tool);
}

it('is one instance for the component around <wire-loom>, its reference, (init) and a panel', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(Editor);
  await FlowHarness.find(fixture).settle();
  const { flow, heard, kit, tool } = fixture.componentInstance;
  expect(heard).toHaveLength(1);
  for (const other of [kit().instance, tool().flow, heard[0]]) expect(other).toBe(flow);
  expect(flow.getNodes().map(({ id }) => id)).toEqual(['a']);
});
