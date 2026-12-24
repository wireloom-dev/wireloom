import { Component, signal, viewChild, type Provider } from '@angular/core';
import type { Node } from '@wireloom/kernel';
import { provideFlowGesture } from '../config';
import { FlowClock, InputPipeline } from '../contracts';
import { WlFlow } from '../flow';
import { injectFlowEvent } from '../state/events';
import { FakeClock, SampleDriver, render, targetOf, testNode } from '../testing-internal';
import { FLOW_OVERRIDES } from '../tokens';
import type { FlowGesture, FlowPart, GestureClaim, NodeEvent } from '../types';
import { WlNodeView } from './index';
import { ShownNodes } from './shown-nodes.test-d';

const names = ['Click', 'DoubleClick', 'ContextMenu', 'MouseEnter', 'MouseMove', 'MouseLeave'] as const;

@Component({ selector: 'app-inside', template: '' })
class Inside {
  readonly heard: string[] = [];
  constructor() {
    for (const name of names) injectFlowEvent(`node${name}`, ({ node }) => this.heard.push(`${name} ${node.id}`));
  }
}

@Component({
  imports: [Inside, ShownNodes, WlFlow, WlNodeView],
  template: `
    <div
      wlFlow
      [(appNodes)]="nodes"
      (nodeClick)="hear('Click', $event)"
      (nodeDoubleClick)="hear('DoubleClick', $event)"
      (nodeContextMenu)="hear('ContextMenu', $event)"
      (nodeMouseEnter)="hear('MouseEnter', $event)"
      (nodeMouseMove)="hear('MouseMove', $event)"
      (nodeMouseLeave)="hear('MouseLeave', $event)"
    >
      <div wlNodeView id="a"><app-inside /></div>
    </div>
  `,
})
class Page {
  readonly nodes = signal<readonly Node[]>([testNode('a', 0, 0)]);
  readonly heard: { name: string; payload: NodeEvent; known: Node | undefined }[] = [];
  readonly inside = viewChild.required(Inside);
  readonly pipeline = viewChild.required(WlFlow, { read: InputPipeline });
  hear(name: string, payload: NodeEvent): void {
    this.heard.push({ name, payload, known: this.nodes()[0] });
  }
}

const node = targetOf({ kind: 'node', id: 'a' });

/** Takes every press that moves. */
class Drag implements FlowGesture {
  readonly name = 'test-drag';
  readonly priority = 1;
  recognize(): GestureClaim {
    return {
      threshold: { distance: 1 },
      start: () => ({ move: () => undefined, end: () => undefined, cancel: () => undefined }),
    };
  }
}

async function page(...providers: Provider[]) {
  const clock = new FakeClock();
  const rendered = await render(Page, [
    { provide: FLOW_OVERRIDES, useValue: [{ provide: FlowClock, useValue: clock }] },
    ...providers,
  ]);
  const { component } = rendered;
  return {
    ...rendered,
    driver: new SampleDriver(component.pipeline(), clock),
    names: () => component.heard.splice(0).map(({ name }) => name),
  };
}

describe('the outputs about nodes', () => {
  it('fire for the pointer on a node, with the event and the node of the application', async () => {
    const { component, driver } = await page();
    driver.move({ x: 1, y: 1 }, node);
    driver.down({ x: 1, y: 1 }, node);
    driver.up();
    driver.move({ x: 500, y: 500 }, targetOf({ kind: 'pane' }));
    const heard = component.heard.map(({ name }) => name);
    expect(heard).toContain('Click');
    expect(heard[0]).toBe('MouseEnter');
    expect(heard.at(-1)).toBe('MouseLeave');
    for (const { payload, known } of component.heard) {
      expect(Object.keys(payload).sort()).toEqual(['event', 'node']);
      expect(payload.event).toBeInstanceOf(MouseEvent);
      expect(payload.node).toBe(known);
    }
  });

  it('are heard by a child through injectFlowEvent()', async () => {
    const { component, driver } = await page();
    driver.move({ x: 1, y: 1 }, node);
    driver.down({ x: 1, y: 1 }, node);
    driver.up();
    expect(component.heard.length).toBeGreaterThan(2);
    expect(component.inside().heard).toEqual(component.heard.map(({ name }) => `${name} a`));
  });

  it('do not tell of a click when the press became a gesture', async () => {
    const { driver, names } = await page(provideFlowGesture(Drag));
    driver.down({ x: 1, y: 1 }, node);
    driver.up();
    expect(names()).toContain('Click');
    driver.drag({ x: 1, y: 1 }, { x: 80, y: 1 }, node);
    expect(names()).not.toContain('Click');
  });

  it('do not fire for a node that is not there any more, nor for another part', async () => {
    const { driver, names } = await page();
    for (const part of [{ kind: 'node', id: 'gone' }, { kind: 'pane' }] satisfies FlowPart[]) {
      driver.move({ x: 1, y: 1 }, targetOf(part));
      driver.down({ x: 1, y: 1 }, targetOf(part));
      driver.up();
    }
    expect(names()).toEqual([]);
  });
});
