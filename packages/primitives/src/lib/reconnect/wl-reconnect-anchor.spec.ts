import { Component, inject, signal } from '@angular/core';
import type { HandleType } from '@wireloom/kernel';
import { ElementRegistry, FlowEvents } from '../contracts';
import { WlEdge } from '../edge';
import { WlFlow } from '../flow';
import { render } from '../testing-internal';
import { WlReconnectAnchor } from './index';

let runtime: { registry: ElementRegistry; events: FlowEvents };

@Component({ selector: 'app-probe', template: '' })
class Probe {
  constructor() {
    runtime = { registry: inject(ElementRegistry), events: inject(FlowEvents) };
  }
}

@Component({
  imports: [Probe, WlEdge, WlFlow, WlReconnectAnchor],
  template: `
    <div wlFlow>
      <app-probe />
      <svg>
        <svg:g wlEdge id="e" source="a" target="b">
          @if (shown()) {
            <svg:circle wlReconnectAnchor [type]="type()" dragThreshold="3" [(reconnecting)]="busy" />
          }
        </svg:g>
      </svg>
    </div>
  `,
})
class Page {
  readonly type = signal<HandleType>('source');
  readonly busy = signal(false);
  readonly shown = signal(true);
}

@Component({
  imports: [WlFlow, WlReconnectAnchor],
  template: `<div wlFlow><b wlReconnectAnchor type="source"></b></div>`,
})
class Outside {}

describe('wlReconnectAnchor', () => {
  it('is an end of its edge for a pointer, with its threshold', async () => {
    const { component, element, fixture, host } = await render(Page);
    const circle = element('.wl-reconnect-anchor');
    const target = () => runtime.registry.resolve([circle], host);
    expect(target()).toMatchObject({
      part: { kind: 'reconnect-anchor', edgeId: 'e', type: 'source', dragThreshold: 3 },
      edgeId: 'e',
      noPan: true,
    });
    component.type.set('target');
    await fixture.whenStable();
    expect(target().part).toMatchObject({ type: 'target' });
  });

  it('is reconnecting while its end of its edge moves', async () => {
    const { component, fixture } = await render(Page);
    const tell = (name: 'reconnectStart' | 'reconnectEnd', id: string, handleType: HandleType): boolean => {
      const edge = { id, source: 'a', target: 'b' };
      // The state at the end does not matter here.
      const connectionState = {} as never;
      runtime.events.emit(name, { event: new MouseEvent('pointermove'), edge, handleType, connectionState });
      return component.busy();
    };
    // The events name the end that stays.
    expect(tell('reconnectStart', 'e', 'source')).toBe(false);
    expect(tell('reconnectStart', 'other', 'target')).toBe(false);
    expect(tell('reconnectStart', 'e', 'target')).toBe(true);
    expect(tell('reconnectEnd', 'e', 'target')).toBe(false);
    component.shown.set(false);
    await fixture.whenStable();
    expect(tell('reconnectStart', 'e', 'target')).toBe(false);
  });

  it('needs an edge around it', async () => {
    await expect(render(Outside)).rejects.toThrow('wlReconnectAnchor must be used inside an edge.');
  });
});
