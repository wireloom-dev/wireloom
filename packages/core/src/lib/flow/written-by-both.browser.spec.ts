// The application and the flow write the same arrays, with the real mouse and keyboard of a browser: its order of
// events, its focus and its frames. All orders of events are in the spec next to this one.
import { Component, ViewEncapsulation, signal } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { cdp, userEvent } from 'vitest/browser';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { Handle } from '../handle';
import { WlNodeType } from '../nodes';
import { Wireloom } from './wireloom';

type Counted = Node<{ count: number }>;
const counted = (id: string, x: number, y: number): Counted => ({
  id,
  type: 'counted',
  position: { x, y },
  data: { count: 0 },
});

@Component({
  selector: 'app-root',
  imports: [Handle, Wireloom, WlNodeType],
  template: `
    <div style="width: 380px; height: 400px">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [nodeOrigin]="[0, 0]" (connect)="label()">
        <ng-template wlNodeType="counted" let-node>
          <wl-handle type="target" position="left" />
          <div class="box">
            <button type="button" (click)="count(node.id)">{{ node.data['count'] }}</button>
          </div>
          <wl-handle type="source" position="right" />
        </ng-template>
      </wire-loom>
    </div>
  `,
  styles: '.box { width: 80px; height: 30px; padding: 10px; background: silver }',
  styleUrl: '../../../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly nodes = signal([counted('a', 30, 30), counted('b', 230, 30), counted('c', 30, 200)]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
  count(id: string): void {
    this.nodes.update((nodes) =>
      nodes.map((node) => (node.id === id ? { ...node, data: { count: node.data.count + 1 } } : node)),
    );
  }
  label(): void {
    this.edges.update((edges) => edges.map((edge) => (edge.id === 'ab' ? { ...edge, label: 'written' } : edge)));
  }
}

interface Protocol {
  send(method: string, params: object): Promise<unknown>;
}

/** The protocol counts from the corner of the outermost page, a test runs in a scaled frame of it. */
function toPage(x: number, y: number): { x: number; y: number } {
  const frame = window.frameElement as HTMLElement | null;
  if (!frame) return { x, y };
  const rect = frame.getBoundingClientRect();
  const scale = rect.width / frame.offsetWidth;
  return { x: rect.left + (frame.clientLeft + x) * scale, y: rect.top + (frame.clientTop + y) * scale };
}

async function show() {
  const page = await render(Page);
  const { component, element } = page;
  const nodeOf = (id: string) => element(`.angular-flow__node[data-id="${id}"]`);
  await vi.waitFor(() => {
    expect(getComputedStyle(nodeOf('a')).visibility).toBe('visible');
  });
  const mouse = (type: string, x: number, y: number, buttons = 0): Promise<unknown> =>
    (cdp() as unknown as Protocol).send('Input.dispatchMouseEvent', {
      type,
      ...toPage(x, y),
      button: buttons ? 'left' : 'none',
      buttons,
      clickCount: buttons,
    });
  const middleOf = (target: Element): [x: number, y: number] => {
    const { x, y, width, height } = target.getBoundingClientRect();
    return [x + width / 2, y + height / 2];
  };
  /** Presses, moves in steps and releases. */
  const drag = async ([x, y]: [number, number], by: [number, number], between?: () => void): Promise<void> => {
    await mouse('mouseMoved', x, y);
    await mouse('mousePressed', x, y, 1);
    for (let step = 1; step <= 8; step++) {
      await mouse('mouseMoved', x + (by[0] * step) / 8, y + (by[1] * step) / 8, 1);
      between?.();
    }
    await mouse('mouseReleased', x + by[0], y + by[1], 1);
    await page.fixture.whenStable();
  };
  const dataOf = (id: string) => component.nodes().find((node) => node.id === id);
  return { ...page, nodeOf, dataOf, middleOf, drag };
}

afterEach(async () => {
  await (cdp() as unknown as Protocol).send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: 0,
    y: 0,
    button: 'left',
  });
});

describe('the application and the flow write the same array', () => {
  it('with one click on a button in a node, which also selects the node', async () => {
    const { nodeOf, dataOf } = await show();
    for (const id of ['a', 'b', 'a']) {
      const button = nodeOf(id).querySelector('button');
      const before = Number(button?.textContent);
      await userEvent.click(button as Element);
      await vi.waitFor(() => {
        expect(button?.textContent).toBe(String(before + 1));
      });
      expect(dataOf(id)?.selected).toBe(true);
      expect(nodeOf(id).classList.contains('selected')).toBe(true);
    }
    expect(['a', 'b'].map((id) => dataOf(id)?.data.count)).toEqual([2, 1]);
  });

  it('between the moves of a drag', async () => {
    const { component, nodeOf, dataOf, middleOf, drag } = await show();
    const { left, top } = nodeOf('c').getBoundingClientRect();
    const [x, y] = middleOf(nodeOf('c'));
    // Beside the button, and more than the threshold.
    await drag([x - 40, y], [80, 40], () => {
      component.count('a');
      component.count('c');
    });
    await vi.waitFor(() => {
      expect(nodeOf('c').getBoundingClientRect().left - left).toBeCloseTo(70, 0);
    });
    // The first of the eight steps only passes the threshold, as upstream.
    expect(nodeOf('c').getBoundingClientRect().top - top).toBeCloseTo(35, 0);
    const { x: toX, y: toY } = dataOf('c')?.position ?? { x: 0, y: 0 };
    expect([toX, toY]).toEqual([expect.closeTo(100, 0), expect.closeTo(235, 0)]);
    expect(['a', 'b', 'c'].map((id) => dataOf(id)?.data.count)).toEqual([8, 0, 8]);
  });

  it('when a line is connected', async () => {
    const { component, element, middleOf, drag } = await show();
    const from = middleOf(element('[data-id="c"] .source'));
    const to = middleOf(element('[data-id="b"] .target'));
    await drag(from, [to[0] - from[0], to[1] - from[1]]);
    expect(component.edges().map(({ source, target, label }) => [source, target, label])).toEqual([
      ['a', 'b', 'written'],
      ['c', 'b', undefined],
    ]);
  });

  it('right before a key that deletes', async () => {
    const { component, nodeOf, dataOf } = await show();
    await userEvent.click(nodeOf('b'), { position: { x: 5, y: 5 } });
    window.addEventListener(
      'keydown',
      () => {
        component.count('a');
      },
      { capture: true, once: true },
    );
    await userEvent.keyboard('{Backspace}');
    await vi.waitFor(() => {
      expect(component.nodes().map(({ id }) => id)).toEqual(['a', 'c']);
    });
    expect(dataOf('a')?.data.count).toBe(1);
    expect(component.edges()).toEqual([]);
  });
});
