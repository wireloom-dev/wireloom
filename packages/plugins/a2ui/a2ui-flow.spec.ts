import { Component, ErrorHandler, TemplateRef, ViewEncapsulation, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { injectNodeContext } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { A2uiFlow, type FlowProblem, type FlowSettings } from './a2ui-flow';
import type { FlowAction, FlowActionName } from './flow-actions';
import type { FlowLayoutGraph, FlowLayoutResult } from './layered-layout';

@Component({
  selector: 'app-task',
  template: `<b>{{ node.data()['label'] }}</b>`,
  encapsulation: ViewEncapsulation.None,
})
class Task {
  protected readonly node = injectNodeContext();
}

@Component({
  imports: [A2uiFlow],
  template: `
    <wl-a2ui-flow
      [nodes]="nodes()"
      [edges]="edges()"
      [positions]="positions()"
      [selected]="selected()"
      [direction]="direction()"
      [fitView]="fitView()"
      [interactive]="interactive()"
      [asked]="asked()"
      [settings]="settings()"
      [content]="card"
      (positionsChange)="wrote.push($event)"
      (selectedChange)="wrote.push($event)"
      (action)="actions.push($event)"
      (problem)="problems.push($event)"
    />
    <ng-template #card let-id
      ><i class="card">{{ id }}</i></ng-template
    >
  `,
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly nodes = signal<unknown>([
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
  ]);
  readonly edges = signal<unknown>([{ id: 'ab', source: 'a', target: 'b' }]);
  readonly positions = signal<unknown>(undefined);
  readonly selected = signal<unknown>(undefined);
  readonly direction = signal<unknown>(undefined);
  readonly fitView = signal(false);
  readonly interactive = signal(true);
  readonly asked = signal<ReadonlySet<FlowActionName>>(
    new Set<FlowActionName>(['nodeClick', 'connect', 'selectionChange', 'nodeMove']),
  );
  readonly settings = signal<FlowSettings>({});
  readonly wrote: unknown[] = [];
  readonly actions: FlowAction[] = [];
  readonly problems: FlowProblem[] = [];
  readonly card = viewChild.required('card', { read: TemplateRef });
}

async function open(prepare?: (page: Page) => void, errors: unknown[] = []) {
  TestBed.configureTestingModule({
    providers: [
      provideWireloomTesting(),
      { provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } },
    ],
  });
  const fixture = TestBed.createComponent(Page);
  prepare?.(fixture.componentInstance);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const flow = root.querySelector('wire-loom') ? FlowHarness.find(fixture) : undefined;
  await flow?.settle();
  const harness = (): FlowHarness => {
    if (!flow) throw new Error('no flow');
    return flow;
  };
  return { fixture, page: fixture.componentInstance, root, harness, node: (id: string) => harness().node(id) };
}

describe('the flow of an agent', () => {
  it('draws the nodes and edges, one below the other, with labels as text', async () => {
    const { root, node, harness } = await open((page) => {
      page.nodes.set([{ id: 'a', label: '<b onclick="x()">A</b>', type: 'nobody' }, { id: 'b' }]);
    });
    expect(harness().nodeIds()).toEqual(['a', 'b']);
    expect(harness().edgeIds()).toEqual(['ab']);
    expect(node('a').element.textContent).toContain('<b onclick="x()">A</b>');
    expect(root.querySelector('.angular-flow__node b')).toBeNull();
    expect(node('a').element.classList).toContain('angular-flow__node-default');
    expect(node('b').position().y).toBeGreaterThan(node('a').position().y);
  });

  it.each([
    ['LR', 'x', 1],
    ['RL', 'x', -1],
    ['BT', 'y', -1],
    ['sideways', 'y', 1],
  ] as const)('goes the way %s', async (direction, axis, sign) => {
    const { node } = await open((page) => {
      page.direction.set(direction);
    });
    expect(Math.sign(node('b').position()[axis] - node('a').position()[axis])).toBe(sign);
  });

  it('draws the types of the application, and no others', async () => {
    const { root } = await open((page) => {
      page.settings.set({ nodeTypes: { task: Task } });
      page.nodes.set([
        { id: 'a', type: 'task', label: 'Own' },
        { id: 'b', type: 'other', label: 'Other' },
      ]);
    });
    expect([...root.querySelectorAll('app-task b')].map((each) => each.textContent)).toEqual(['Own']);
  });

  it('shows the component a node names', async () => {
    const { root, node } = await open((page) => {
      page.nodes.set([{ id: 'a', slot: 'first-card', label: 'Order' }, { id: 'b' }]);
    });
    expect([...root.querySelectorAll('.card')].map((each) => each.textContent)).toEqual(['first-card']);
    expect(node('a').element.getAttribute('aria-label')).toBe('Order');
    expect(node('a').handles()).toHaveLength(2);
  });

  it('writes one node for one changed node', async () => {
    const { page, harness } = await open();
    const before = harness().runtime.nodes.list();
    page.nodes.set([
      { id: 'a', label: 'A' },
      { id: 'b', label: 'New' },
    ]);
    await harness().settle();
    const after = harness().runtime.nodes.list();
    expect(after[0]).toBe(before[0]);
    expect(after[1]?.data).toEqual({ label: 'New' });
    expect(after[1]?.position).toBe(before[1]?.position);
  });

  it('places a node that comes later, and leaves the one the user has moved', async () => {
    const { page, node, harness } = await open();
    await node('b').dragTo({ x: 400, y: 300 });
    page.nodes.set([{ id: 'a', label: 'A' }, { id: 'b', label: 'Moved' }, { id: 'c' }]);
    page.edges.set([
      { id: 'ab', source: 'a', target: 'b' },
      { id: 'bc', source: 'b', target: 'c' },
    ]);
    await harness().settle();
    expect(node('b').position()).toEqual({ x: 400, y: 300 });
    expect(node('c').position().y).toBeGreaterThan(300);
    // The agent says where it goes, which is the last word.
    page.nodes.set([{ id: 'a' }, { id: 'b', x: 5, y: 6 }, { id: 'c' }]);
    await harness().settle();
    expect(node('b').position()).toEqual({ x: 5, y: 6 });
  });

  it('tells nothing when nobody has asked', async () => {
    const { page, node, harness } = await open((each) => {
      each.asked.set(new Set());
    });
    await node('a').click();
    await node('a').drag({ x: 30, y: 0 });
    await harness().advance(350);
    expect(page.actions).toEqual([]);
    expect(node('a').handle('source').isConnectable()).toBe(false);
    expect(harness().edgeIds()).toEqual(['ab']);
  });

  it('tells of a click, and of the selection once the user is done', async () => {
    const { page, node, harness } = await open();
    await node('a').click();
    expect(page.actions).toEqual([{ name: 'nodeClick', context: { nodeId: 'a' } }]);
    await node('b').click();
    expect(page.wrote).toEqual([['a'], ['b']]);
    await harness().advance(350);
    expect(page.actions.slice(2)).toEqual([{ name: 'selectionChange', context: { nodeIds: ['b'], edgeIds: [] } }]);
  });

  it('selects what the agent selects, without telling it back', async () => {
    const { page, node, harness } = await open((each) => {
      each.selected.set(['a']);
    });
    expect(node('a').isSelected()).toBe(true);
    page.selected.set(['b']);
    await harness().settle();
    expect([node('a').isSelected(), node('b').isSelected()]).toEqual([false, true]);
    await harness().advance(350);
    expect(page.actions).toEqual([]);
    expect(page.wrote).toEqual([]);
  });

  it('shows a new connection until the agent says what the edges are', async () => {
    const { page, harness } = await open((each) => {
      each.nodes.set([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    });
    await harness().connect({ source: 'b', target: 'c' });
    expect(page.actions).toEqual([{ name: 'connect', context: { source: 'b', target: 'c' } }]);
    page.nodes.set([{ id: 'a' }, { id: 'b', label: 'B' }, { id: 'c' }]);
    await harness().settle();
    expect(harness().edgeIds()).toHaveLength(2);
    page.edges.set([{ id: 'ab', source: 'a', target: 'b', label: 'only this' }]);
    await harness().settle();
    expect(harness().edgeIds()).toEqual(['ab']);
  });

  it('writes places back beside the ones that are there', async () => {
    const { page, node } = await open((each) => {
      each.positions.set({ a: { x: 0, y: 0 }, gone: { x: 1, y: 1 } });
    });
    await node('b').dragTo({ x: 200, y: 200 });
    expect(page.wrote).toContainEqual({ a: { x: 0, y: 0 }, b: { x: 200, y: 200 } });
    expect(page.actions.filter(({ name }) => name === 'nodeMove')).toEqual([
      { name: 'nodeMove', context: { nodes: [{ id: 'b', x: 200, y: 200 }] } },
    ]);
  });

  it('tells of moves with the keys once', async () => {
    const { page, node, harness } = await open();
    await node('a').click();
    node('a').element.focus();
    const from = node('a').position();
    await harness().press('ArrowRight');
    await harness().press('ArrowRight');
    const to = node('a').position();
    expect(to.x).toBeGreaterThan(from.x);
    await harness().advance(350);
    expect(page.actions.filter(({ name }) => name === 'nodeMove')).toEqual([
      { name: 'nodeMove', context: { nodes: [{ id: 'a', ...to }] } },
    ]);
  });

  it('does not delete, and does not say that it does', async () => {
    const { page, root, node, harness } = await open();
    await node('a').click();
    await harness().press('Backspace', 'Delete');
    expect(harness().nodeIds()).toEqual(['a', 'b']);
    const spoken = () => root.querySelector('[wlkitdescriptions]')?.textContent;
    expect(spoken()).toContain('arrow keys');
    expect(spoken()).not.toContain('delete');
    page.settings.set({ ariaLabelConfig: { 'node.a11yDescription.keyboardDisabled': 'Eingabe wählt aus.' } });
    await harness().settle();
    expect(spoken()).toContain('Eingabe wählt aus.');
  });

  it('keeps still when it is not interactive', async () => {
    const { page, node } = await open((each) => {
      each.interactive.set(false);
    });
    const from = node('a').position();
    await node('a').drag({ x: 50, y: 50 });
    await node('a').click();
    expect(node('a').position()).toEqual(from);
    expect(node('a').isSelected()).toBe(false);
    expect(page.actions.map(({ name }) => name)).toContain('nodeClick');
  });

  it('reports what it had to leave out, once', async () => {
    const { page, harness } = await open((each) => {
      each.edges.set([{ source: 'a', target: 'x' }]);
    });
    expect(page.problems).toEqual([]);
    await harness().advance(1000);
    page.nodes.set([{ id: 'a', label: 'Other' }, { id: 'b' }]);
    await harness().settle();
    await harness().advance(5000);
    expect(page.problems).toEqual([
      { code: 'dropped', message: 'Left out of the diagram: /edges/0: there is no node "x".' },
    ]);
    // An edge that is only ahead of its node is no problem.
    page.edges.set([{ source: 'a', target: 'late' }]);
    await harness().settle();
    await harness().advance(500);
    page.nodes.set([{ id: 'a' }, { id: 'late' }]);
    await harness().settle();
    await harness().advance(5000);
    expect(page.problems).toHaveLength(1);
  });

  it('refuses a diagram that is too large, and shows it once it is smaller', async () => {
    const { page, root, fixture } = await open((each) => {
      each.settings.set({ limits: { nodes: 1 } });
    });
    expect(root.querySelector('[role=status]')?.textContent).toBe(
      'The diagram has more than 1 nodes and is not shown. Send fewer.',
    );
    expect(root.querySelector('wire-loom')).toBeNull();
    expect(page.problems.map(({ code }) => code)).toEqual(['refused']);
    page.nodes.set([{ id: 'a' }]);
    page.edges.set([]);
    await fixture.whenStable();
    expect(root.querySelectorAll('.angular-flow__node')).toHaveLength(1);
  });
});

describe('the layout engine of the application', () => {
  const row = ({ nodes }: FlowLayoutGraph): FlowLayoutResult => ({
    positions: nodes.map(({ id }, index) => ({ id, x: index * 500, y: 0 })),
  });

  it('gets the measured nodes, and places them', async () => {
    const asked: FlowLayoutGraph[] = [];
    const layout = {
      layout: (graph: FlowLayoutGraph): Promise<FlowLayoutResult> => {
        asked.push(graph);
        return Promise.resolve(row(graph));
      },
    };
    const { page, node, harness } = await open((each) => {
      each.settings.set({ layout });
      each.edges.set([
        { id: 'ab', source: 'a', target: 'b' },
        { id: 'aa', source: 'a', target: 'a' },
      ]);
    });
    await harness().settle();
    expect(node('b').position()).toEqual({ x: 500, y: 0 });
    expect(asked).toHaveLength(1);
    expect(asked[0]?.edges).toEqual([{ id: 'ab', source: 'a', target: 'b' }]);
    expect(asked[0]?.incremental).toBe(false);
    // A label is no reason to move everything.
    page.nodes.set([
      { id: 'a', label: 'Else' },
      { id: 'b', label: 'B' },
    ]);
    await harness().settle();
    expect(asked).toHaveLength(1);
    page.edges.set([]);
    await harness().settle();
    expect(asked).toHaveLength(2);
    expect(asked[1]?.incremental).toBe(true);
  });

  it('is stopped when its answer would be too late, and reported when it fails', async () => {
    const errors: unknown[] = [];
    const waiting: { signal: AbortSignal; fail: (error: Error) => void; done: (result: FlowLayoutResult) => void }[] =
      [];
    const layout = {
      layout: (_: FlowLayoutGraph, signal: AbortSignal) =>
        new Promise<FlowLayoutResult>((done, fail) => {
          waiting.push({ signal, fail, done });
        }),
    };
    const { page, node, harness, fixture } = await open((each) => {
      each.settings.set({ layout });
    }, errors);
    const from = node('b').position();
    page.edges.set([]);
    await harness().settle();
    expect(waiting.map(({ signal }) => signal.aborted)).toEqual([true, false]);
    waiting[0]?.done({ positions: [{ id: 'b', x: 999, y: 999 }] });
    waiting[1]?.fail(new Error('no layout'));
    await harness().settle();
    expect(node('b').position()).toEqual(from);
    expect(errors).toEqual([new Error('no layout')]);
    page.edges.set([{ source: 'b', target: 'a' }]);
    await harness().settle();
    fixture.destroy();
    expect(waiting[2]?.signal.aborted).toBe(true);
  });

  it('is not asked when the agent has placed everything', async () => {
    const layout = { layout: vi.fn(row) };
    const { node } = await open((each) => {
      each.settings.set({ layout });
      each.nodes.set([
        { id: 'a', x: 1, y: 2 },
        { id: 'b', x: 3, y: 400 },
      ]);
    });
    expect(layout.layout).not.toHaveBeenCalled();
    expect(node('b').position()).toEqual({ x: 3, y: 400 });
  });
});
