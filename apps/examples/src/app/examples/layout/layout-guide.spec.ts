// The samples of docs/guides/plugins/layout.md, used as an application would, against the built packages.
import { TestBed } from '@angular/core/testing';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import type { LayoutEngine, LayoutGraph } from '@wireloom/layout';
import { engine as elkInThePage } from '../../../../../docs/src/samples/plugins/layout/elk-in-the-page';
import { engine as dagreInAWorker } from '../../../../../docs/src/samples/plugins/layout/in-a-worker';
import { rowsEngine } from '../../../../../docs/src/samples/plugins/layout/own-engine';
import { TidyFlow } from '../../../../../docs/src/samples/plugins/layout/tidy-up';
import { engine as elkInAWorker } from '../../../../../docs/src/samples/plugins/layout/with-elk';

const graph: LayoutGraph = {
  nodes: ['a', 'b', 'c'].map((id) => ({ id, width: 100, height: 40, x: 0, y: 0, fixed: false })),
  edges: [{ id: 'ab', source: 'a', target: 'b' }],
  direction: 'TB',
  nodeSpacing: 20,
  layerSpacing: 30,
  incremental: false,
};
const layOut = async (engine: LayoutEngine) => engine.layout(graph, new AbortController().signal);

it('tidies up on a click, and the nodes travel', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(TidyFlow);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
  for (let i = 0; i < 10; i++) await flow.settle();
  await flow.advance(400);
  const at = (id: string) => flow.node(id).position();
  expect(at('build').x).toBe(at('test').x);
  expect(at('build').x).toBeGreaterThan(at('plan').x + 100);
  expect(Math.abs(at('build').y - at('test').y)).toBeGreaterThan(40);
});

it('puts nodes into rows with an engine of its own', async () => {
  expect(await layOut(rowsEngine(2))).toEqual({
    positions: [
      { id: 'a', x: 0, y: 0 },
      { id: 'b', x: 120, y: 0 },
      { id: 'c', x: 0, y: 70 },
    ],
  });
});

it('runs ELK in the page', async () => {
  const at = new Map((await layOut(elkInThePage)).positions.map(({ id, x, y }) => [id, { x, y }]));
  expect(at.get('b')?.y).toBe((at.get('a')?.y ?? 0) + 70);
});

// jsdom has no workers. That the real ones start and answer is in e2e/examples/layout.spec.ts.
it.each([
  ['dagre', dagreInAWorker],
  ['ELK', elkInAWorker],
])('makes the worker of %s when there is something to lay out, and ends it when nobody waits', async (_, engine) => {
  const made: unknown[] = [];
  const postMessage = vi.fn();
  const terminate = vi.fn();
  vi.stubGlobal(
    'Worker',
    class {
      readonly postMessage = postMessage;
      readonly terminate = terminate;
      readonly addEventListener = vi.fn();
      constructor(...given: unknown[]) {
        made.push(given[1]);
      }
    },
  );
  const taken = new AbortController();
  engine.release?.();
  expect(made).toEqual([]);
  void engine.layout({ ...graph, edges: [] }, taken.signal);
  await vi.waitFor(() => {
    expect(postMessage).toHaveBeenCalled();
  });
  expect(made).toEqual([{ type: 'module' }]);
  taken.abort();
  await vi.waitFor(() => {
    expect(terminate).toHaveBeenCalled();
  });
  vi.unstubAllGlobals();
});
