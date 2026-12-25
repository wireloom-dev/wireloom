// An application that loads, an agent or another person: many writes of the flow and of the application in turns,
// with everything in between that such code waits for. Angular must not take it for an endless loop.
import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { Node } from '@wireloom/kernel';
import { injectFlow, provideFlow } from '@wireloom/primitives';
import { provideWireloomTesting } from '@wireloom/primitives/testing';
import { Wireloom } from './wireloom';

/** Hidden: the arrays are what this is about, and drawing hundreds of nodes takes most of the time. */
const node = (id: string): Node => ({ id, position: { x: 0, y: 0 }, hidden: true, data: {} });

@Component({
  imports: [Wireloom],
  providers: [provideFlow()],
  template: `<p>{{ progress() }}</p>
    <wire-loom [(nodes)]="nodes" />`,
})
class Loading {
  readonly flow = injectFlow();
  readonly nodes = signal<Node[]>([]);
  readonly progress = signal(0);
}

const task = () => new Promise((done) => setTimeout(done));
/** What is waited for, and how often: a timer takes its time, and Angular counts to 100. */
const pauses: [name: string, times: number, pause: (fixture: ComponentFixture<Loading>) => unknown][] = [
  ['nothing', 300, () => undefined],
  ['a microtask', 300, () => Promise.resolve()],
  [
    'five microtasks',
    300,
    async () => {
      for (let i = 0; i < 4; i++) await Promise.resolve();
    },
  ],
  ['a task', 110, task],
  ['a render', 110, (fixture) => fixture.whenStable()],
];
/** What happens in one turn; what is written has a name of its own, so that it can be missed. */
const turns: Record<string, (page: Loading, name: string) => void> = {
  'the flow': ({ flow }, name) => {
    flow.addNodes(node(`flow-${name}`));
  },
  'the application, then the flow': ({ flow, nodes, progress }, name) => {
    progress.update((n) => n + 1);
    nodes.update((all) => [...all, node(`app-${name}`)]);
    flow.addNodes(node(`flow-${name}`));
  },
  'the flow, then the application': ({ flow, nodes, progress }, name) => {
    flow.addNodes(node(`flow-${name}`));
    nodes.update((all) => [...all, node(`app-${name}`)]);
    progress.update((n) => n + 1);
  },
};

// Hundreds of renders take a second alone, and much longer beside other suites on a busy machine.
describe.each(pauses)('with %s in between, %i times', { timeout: 30_000 }, (_, times, pause) => {
  let fixture: ComponentFixture<Loading>;
  let page: Loading;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    fixture = TestBed.createComponent(Loading);
    page = fixture.componentInstance;
    await fixture.whenStable();
  });

  /** Everything is there, once, in both. */
  async function expectAll(writers: readonly string[]): Promise<void> {
    await task();
    await fixture.whenStable();
    const ids = page.nodes().map(({ id }) => id);
    const expected = writers.flatMap((writer) => Array.from({ length: times }, (_, i) => `${writer}-${String(i)}`));
    expect([...ids].sort()).toEqual(expected.sort());
    expect(page.flow.getNodes()).toEqual(page.nodes());
  }

  it.each(Object.entries(turns))('%s', async (name, turn) => {
    for (let i = 0; i < times; i++) {
      turn(page, String(i));
      await pause(fixture);
    }
    await expectAll(name === 'the flow' ? ['flow'] : ['app', 'flow']);
  });

  it('the application alone, after one write of the flow', async () => {
    page.flow.addNodes(node('flow'));
    for (let i = 0; i < times; i++) {
      page.progress.set(i);
      await pause(fixture);
    }
    await fixture.whenStable();
    expect(page.nodes().map(({ id }) => id)).toEqual(['flow']);
  });
});
