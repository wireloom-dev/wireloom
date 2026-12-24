// Anchors on plain elements with nothing but primitives.css, moved with the mouse of the browser itself.
import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { cdp } from 'vitest/browser';
import { EdgesState, NodesState } from '../contracts';
import { WlEdge, WlEdgeLayer } from '../edge';
import { WlFlow } from '../flow';
import { WlHandle } from '../handle';
import { WlNode } from '../node';
import { ShownNodes } from '../node/shown-nodes.test-d';
import { render } from '../testing-internal';
import { WlViewport } from '../viewport';
import { WlReconnectAnchor } from './index';

let state: NodesState;
const edges = signal<readonly Edge[]>([]);

@Component({ selector: 'app-probe', template: '' })
class Probe {
  constructor() {
    state = inject(NodesState);
    const write = (next: readonly Edge[]): void => {
      edges.set(next);
    };
    inject(EdgesState)
      .connectArray({ value: edges, initial: signal(undefined), write })
      .sync();
  }
}

@Component({
  selector: 'g[appLink]',
  imports: [WlReconnectAnchor],
  hostDirectives: [{ directive: WlEdge, inputs: ['id'] }],
  template: `
    @if (!busy()) {
      <svg:path [attr.d]="edge.path()" stroke="black" fill="none" />
    }
    <svg:rect wlReconnectAnchor type="target" x="200" y="20" width="20" height="20" [(reconnecting)]="busy" />
  `,
})
class Link {
  protected readonly edge = inject(WlEdge);
  protected readonly busy = signal(false);
}

@Component({
  imports: [Link, Probe, ShownNodes, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlViewport],
  template: `
    <div style="width: 600px; height: 400px">
      <section
        wlFlow
        [(appNodes)]="nodes"
        (reconnect)="log.push($event.oldEdge.id + ' to ' + $event.newConnection.target)"
        (reconnectStart)="log.push('start ' + $event.handleType)"
        (reconnectEnd)="log.push('end ' + $event.handleType)"
      >
        <app-probe />
        <article wlViewport>
          <svg wlEdgeLayer>
            @for (edge of edges(); track edge.id) {
              <g appLink [id]="edge.id"></g>
            }
          </svg>
          @for (node of nodes(); track node.id) {
            <div class="box" wlNode [id]="node.id">
              <i wlHandle type="target" position="left"></i>
              <i wlHandle type="source" position="right" style="left: 90px"></i>
            </div>
          }
        </article>
      </section>
    </div>
  `,
  // The last rule belongs into primitives.css: plan/icr/WP-131-anchor-styles.md.
  styles: `
    .box {
      width: 100px;
      height: 40px;
    }
    .box > * {
      position: absolute;
      top: 15px;
      left: 0;
      width: 10px;
      height: 10px;
    }
    .wl-reconnect-anchor {
      pointer-events: all;
    }
  `,
  styleUrl: '../../../styles/primitives.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly nodes = signal<readonly Node[]>([
    { id: 'a', position: { x: 0, y: 200 }, data: {} },
    { id: 'b', position: { x: 300, y: 100 }, data: {} },
    { id: 'c', position: { x: 300, y: 300 }, data: {} },
  ]);
  readonly edges = edges;
  readonly log: string[] = [];
}

/** The protocol counts from the corner of the outermost page, a test runs in a scaled frame of it. */
function mouseOf(flow: Element) {
  const { left, top } = flow.getBoundingClientRect();
  const frame = window.frameElement as HTMLElement | null;
  const outer = frame?.getBoundingClientRect();
  const scale = frame && outer ? outer.width / frame.offsetWidth : 1;
  const protocol = cdp() as unknown as { send(method: string, params: object): Promise<unknown> };
  return (type: string, [x, y]: readonly [number, number], more: object = {}) =>
    protocol.send('Input.dispatchMouseEvent', {
      type,
      x: (outer?.left ?? 0) + ((frame?.clientLeft ?? 0) + left + x) * scale,
      y: (outer?.top ?? 0) + ((frame?.clientTop ?? 0) + top + y) * scale,
      ...more,
    });
}

it('dragging an anchor of a headless edge moves its end', async () => {
  edges.set([{ id: 'e', source: 'a', target: 'b' }]);
  const { component, element, fixture, host } = await render(Page);
  await expect.poll(() => state.handles('c')?.target).toHaveLength(1);
  await fixture.whenStable();
  const mouse = mouseOf(element('section'));
  const pressed = { button: 'left', buttons: 1, clickCount: 1 };
  await mouse('mouseMoved', [210, 30]);
  await mouse('mousePressed', [210, 30], pressed);
  await mouse('mouseMoved', [250, 250], pressed);
  await fixture.whenStable();
  expect([component.log, host.querySelector('path')]).toEqual([['start source'], null]);
  await mouse('mouseMoved', [305, 320], pressed);
  await mouse('mouseReleased', [305, 320], { ...pressed, buttons: 0 });
  await fixture.whenStable();
  expect(component.log).toEqual(['start source', 'e to c', 'end source']);
  expect(edges()).toMatchObject([{ source: 'a', target: 'c' }]);
  expect(host.querySelector('path')).not.toBeNull();
});
