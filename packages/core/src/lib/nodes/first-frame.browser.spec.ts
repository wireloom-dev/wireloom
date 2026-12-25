// What a person sees of nodes whose size nobody knows, frame by frame: never one that is hidden, without its edges, or
// in a viewport that is put right a frame later. React Flow draws none of these either.
import { Component, ErrorHandler, ViewEncapsulation, signal } from '@angular/core';
import type { Edge, Node, NodeChange } from '@wireloom/kernel';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';

const at = (index: number): Node => ({
  id: `n${index.toString()}`,
  position: { x: index * 220 - 300, y: (index % 3) * 120 },
  data: { label: `Node ${index.toString()}` },
});
const between = (from: number, to: number): Edge => ({
  id: `e${from.toString()}-${to.toString()}`,
  source: `n${from.toString()}`,
  target: `n${to.toString()}`,
});
const nodesOf = (count: number): Node[] => Array.from({ length: count }, (_, index) => at(index));
const edgesOf = (count: number): Edge[] => Array.from({ length: count - 1 }, (_, index) => between(index, index + 1));

@Component({
  selector: 'app-flows',
  imports: [Wireloom],
  template: `
    @for (flow of flows(); track $index) {
      <div class="pane" [hidden]="closed()">
        <wire-loom [(nodes)]="flow.nodes" [(edges)]="flow.edges" fitView (nodeChanges)="changed($event.toArray())" />
      </div>
    }
  `,
  styles: '.pane:not([hidden]) { width: 700px; height: 400px }',
  styleUrl: '../../../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly closed = signal(false);
  readonly flows = signal<ReturnType<typeof flowOf>[]>([]);
  /** Hears of the changes of every flow. */
  changed: (changes: readonly NodeChange[]) => void = () => undefined;
}
const flowOf = (count: number) => ({ nodes: signal(nodesOf(count)), edges: signal(edgesOf(count)) });

/** What is in the DOM after the last script of a frame, just before it is painted. */
interface Frame {
  readonly nodes: number;
  readonly hidden: number;
  readonly edges: number;
  readonly viewports: string;
}

function watchFrames(host: HTMLElement): { frames: Frame[]; stop: () => void } {
  const frames: Frame[] = [];
  let request = 0;
  const all = (selector: string): Element[] => [...host.querySelectorAll(selector)];
  const look = (): void => {
    // Observed anew in each frame, it is told after all that the libraries do in theirs.
    const observer = new ResizeObserver(() => {
      observer.disconnect();
      const nodes = all('.angular-flow__node');
      frames.push({
        nodes: nodes.length,
        hidden: nodes.filter((node) => getComputedStyle(node).visibility !== 'visible').length,
        edges: all('.angular-flow__edge-path').length,
        viewports: all('.angular-flow__viewport')
          .map((viewport) => getComputedStyle(viewport).transform)
          .join(),
      });
    });
    observer.observe(host);
    request = requestAnimationFrame(look);
  };
  request = requestAnimationFrame(look);
  return {
    frames,
    stop: () => {
      cancelAnimationFrame(request);
    },
  };
}

const pause = async (frames: number): Promise<void> => {
  for (let frame = 0; frame < frames; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
};

const errors: unknown[] = [];
beforeEach(() => {
  errors.length = 0;
});
afterEach(() => {
  expect(errors).toEqual([]);
});

/** An empty page, with a watcher that is there before the first flow. */
async function open() {
  const { component: page, host } = await render(Page, [
    { provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } },
  ]);
  const { frames, stop } = watchFrames(host);
  onTestFinished(stop);
  await pause(3);
  return { page, frames };
}

const looks = (frames: readonly Frame[]): Frame[] =>
  frames.filter((frame, index) => frame.nodes > 0 && JSON.stringify(frame) !== JSON.stringify(frames[index - 1]));

it.each([
  { flows: 1, nodes: 3 },
  { flows: 1, nodes: 200 },
  { flows: 20, nodes: 3 },
])('draws $flows new flows of $nodes nodes once, as they stay', async ({ flows, nodes }) => {
  const { page, frames } = await open();
  page.flows.set(Array.from({ length: flows }, () => flowOf(nodes)));
  await vi.waitUntil(() => frames.at(-1)?.nodes, { timeout: 10_000 });
  await pause(10);

  expect(looks(frames)).toEqual([
    { nodes: flows * nodes, hidden: 0, edges: flows * (nodes - 1), viewports: frames.at(-1)?.viewports },
  ]);
  // The view fits: that it was fitted is seen by its zoom.
  expect(frames.at(-1)?.viewports).toContain('matrix(');
  expect(frames.at(-1)?.viewports).not.toContain('matrix(1, 0, 0, 1, 0, 0)');
});

it('draws a node that is added once, with its edge', async () => {
  const { page, frames } = await open();
  const flow = flowOf(3);
  page.flows.set([flow]);
  await pause(5);
  const viewports = frames.at(-1)?.viewports;
  frames.length = 0;

  flow.nodes.update((nodes) => [...nodes, at(3)]);
  flow.edges.update((edges) => [...edges, between(2, 3)]);
  await pause(10);
  expect(looks(frames)).toEqual([
    { nodes: 3, hidden: 0, edges: 2, viewports },
    { nodes: 4, hidden: 0, edges: 3, viewports },
  ]);
});

it('shows nodes that were made in a closed tab when it opens', async () => {
  const { page, frames } = await open();
  page.closed.set(true);
  const flow = flowOf(3);
  page.flows.set([flow]);
  await pause(5);
  flow.nodes.update((nodes) => [...nodes, at(3)]);
  await pause(5);
  expect(frames.at(-1)).toMatchObject({ nodes: 4, hidden: 4 });

  page.closed.set(false);
  await vi.waitFor(() => {
    expect(frames.at(-1)).toMatchObject({ nodes: 4, hidden: 0, edges: 2 });
  });
});

it('goes on when the application adds the next node as soon as the last one has a size', async () => {
  const { page, frames } = await open();
  const flow = flowOf(1);
  const LAST = 40;
  page.changed = (changes) => {
    const index = flow.nodes().length;
    if (index === LAST || !changes.some(({ type }) => type === 'dimensions')) return;
    flow.nodes.update((nodes) => [...nodes, at(index)]);
  };
  page.flows.set([flow]);
  await vi.waitFor(() => {
    expect(frames.at(-1)).toMatchObject({ nodes: LAST, hidden: 0 });
  });
});
