import {
  Component,
  Directive,
  ViewEncapsulation,
  computed,
  model,
  signal,
  viewChild,
  type OnChanges,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  FlowProvider,
  Wireloom,
  addChange,
  injectFlow,
  provideFlow,
  provideWireloom,
  removeChange,
  replaceChange,
  validateGraph,
  type Edge,
  type EdgeChangeset,
  type Node,
  type NodeChangeset,
} from '@wireloom/core';
import { WlFlow, WlNode, WlNodeView, injectFlowRuntime } from '@wireloom/primitives';
import { injectFlowTools, withAgentTools } from '@wireloom/primitives/agent-tools';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { Editor, Page, diagram, open } from './grouping-page.test-d';
import { WlGrouping, injectGrouping, parentsFirst } from './public-api';

const collapsed = async (id = 'g', prepare?: (page: Editor) => void) => {
  const opened = await open(Editor, prepare);
  await opened.run('group.collapse', { nodes: [id] });
  opened.steps.length = 0;
  return opened;
};

/** A chain, `1` to `4`, where `2` hides what follows it. */
const chain = () =>
  open(Editor, (page) => {
    page.nodes.set(['1', '2', '3', '4'].map((id, index) => ({ id, position: { x: index * 200, y: 0 }, data: {} })));
    page.edges.set([
      { id: '1-2', source: '1', target: '2' },
      { id: '2-3', source: '2', target: '3' },
      { id: '1-3', source: '1', target: '3' },
      { id: '3-4', source: '3', target: '4' },
    ]);
  });

describe('while a node is collapsed', () => {
  it('an edge or a node that is added inside is hidden, and an edge drawn to the group stays there', async () => {
    const { flow, run, shown, lines, steps, edge } = await collapsed();
    const { nodes, edges } = flow.runtime;
    edges.addEdges({ id: 'in-c', source: 'in', target: 'c', targetHandle: 'left' });
    edges.addEdges({ id: 'a-a', source: 'a', target: 'a' });
    nodes.addNodes({ id: 'new', parentId: 'h', position: { x: 0, y: 0 }, data: {} });
    await flow.settle();
    expect(steps).toHaveLength(3);
    expect(lines()).toEqual(['in-g', 'g-out', 'in-g']);
    expect(shown()).toEqual(['in', 'g', 'out']);
    await flow.connect({ source: 'out', target: 'g' });
    await run('group.expand', { nodes: ['g'] });
    expect(lines()).toEqual(['in-a', 'a-b', 'b-c', 'c-out', 'in-c', 'a-a', 'out-g']);
    expect(edge('in-c')).toEqual({ id: 'in-c', source: 'in', target: 'c', targetHandle: 'left' });
    expect(shown()).toContain('new');
  });

  it('an edge that is moved to another node belongs to that one', async () => {
    const { flow, run, edge } = await collapsed();
    flow.runtime.edges.updateEdge('in-a', { target: 'out' });
    flow.runtime.edges.updateEdge('c-out', { target: 'in' });
    await run('group.expand', { nodes: ['g'] });
    expect(edge('in-a')).toEqual({ id: 'in-a', source: 'in', target: 'out' });
    expect(edge('c-out')).toEqual({ id: 'c-out', source: 'c', sourceHandle: null, target: 'in' });
  });

  it('a hidden node that is deleted takes its edges along, and undo brings both back', async () => {
    const opened = await collapsed();
    const { flow, lines, state, page } = opened;
    const before = state();
    const { deletedEdges } = await flow.runtime.deletion.deleteElements({ nodes: [{ id: 'a' }] });
    expect(deletedEdges.map(({ id }) => id).sort()).toEqual(['a-b', 'in-a']);
    await flow.settle();
    expect(lines()).toEqual(['g-out']);
    await opened.undo();
    expect(state()).toEqual(before);
    // The same without the service that knows what goes together.
    flow.runtime.transactions.commit({ nodeChanges: [removeChange('a')] });
    await flow.settle();
    expect(page.edges().map(({ id }) => id)).toEqual(['b-c', 'c-out']);
  });

  it('a group that is deleted takes everything in it along', async () => {
    const opened = await collapsed();
    const { flow, state, page } = opened;
    const before = state();
    await flow.node('g').delete();
    expect(page.nodes().map(({ id }) => id)).toEqual(['in', 'out']);
    expect(page.edges()).toEqual([]);
    await opened.undo();
    expect(state()).toEqual(before);
  });

  it('a node that is deleted while it hides what follows it lets that go with its edges', async () => {
    const opened = await chain();
    const { flow, run, state, shown, page } = opened;
    const start = state();
    await run('group.collapse', { nodes: ['2'] });
    const before = state();
    expect(shown()).toEqual(['1', '2']);
    await flow.node('2').delete();
    expect(shown()).toEqual(['1', '3', '4']);
    expect(page.edges()).toEqual(start.edges.filter(({ id }) => id === '1-3' || id === '3-4'));
    await opened.undo();
    expect(state()).toEqual(before);
    await run('group.expand', { nodes: ['2'] });
    expect(state()).toEqual(start);
  });

  it('a child that leaves by another way is shown again, and the application can hide it for itself', async () => {
    const { flow, run, node, shown } = await collapsed('g', (page) => {
      page.nodes.update((nodes) => nodes.map((each) => (each.id === 'a' ? { ...each, hidden: false } : each)));
    });
    // Nothing that is hidden can be shown on its own.
    flow.runtime.nodes.updateNode('a', { hidden: false });
    await flow.settle();
    expect(node('a')?.hidden).toBe(true);
    flow.runtime.nodes.changeParent('a', null);
    await flow.settle();
    expect(shown()).toEqual(['in', 'g', 'a', 'out']);
    expect(node('a')).toMatchObject({ hidden: false, data: { label: 'A' } });
    flow.runtime.nodes.updateNode('a', { hidden: true });
    await run('group.expand', { nodes: ['g'] });
    expect(shown()).toEqual(['in', 'g', 'b', 'h', 'c', 'out']);
  });

  it('data that is replaced as a whole opens it, and a mark that makes no sense does no harm', async () => {
    const { flow, node, shown, edge } = await collapsed();
    flow.runtime.nodes.updateNodeData('g', { label: 'Other' }, { replace: true });
    await flow.settle();
    expect(shown()).toEqual(['in', 'g', 'a', 'b', 'h', 'c', 'out']);
    expect(node('a')?.data).toEqual({ label: 'A' });
    flow.runtime.nodes.updateNodeData('a', { wlGrouping: 'x' });
    flow.runtime.nodes.updateNodeData('b', { wlGrouping: { hidden: null } });
    flow.runtime.nodes.updateNodeData('c', { wlGrouping: { id: 'c', hidden: null, in: 'nobody' } });
    flow.runtime.edges.updateEdgeData('in-a', { wlGrouping: { source: 1, target: { id: 'c' } } });
    await flow.settle();
    expect(shown()).toEqual(['in', 'g', 'a', 'b', 'h', 'c', 'out']);
    expect(node('c')?.data).toEqual({ label: 'C' });
    expect(edge('in-a')).toMatchObject({ source: 'in', target: 'a', data: {} });
  });

  it('nodes that say they are in each other end nowhere', async () => {
    const opened = await open(Editor, (page) => {
      const mark = (id: string, other: string) => ({
        wlGrouping: { id, collapsed: 'edges', in: other, hidden: null, offset: { x: 0, y: 0 } },
      });
      page.nodes.set([
        { id: 'a', position: { x: 0, y: 0 }, data: mark('a', 'b') },
        { id: 'b', position: { x: 0, y: 0 }, data: mark('b', 'a') },
        { id: 'c', position: { x: 0, y: 0 }, data: {} },
      ]);
      page.edges.set([{ id: 'c-a', source: 'c', target: 'a' }]);
    });
    opened.flow.runtime.nodes.addNodes({ id: 'd', position: { x: 0, y: 0 }, data: {} });
    await opened.flow.settle();
    expect(opened.shown()).toEqual(['c', 'd']);
  });

  it('what another participant sends is taken as it is', async () => {
    const { flow, node } = await collapsed();
    flow.runtime.transactions.commit(
      { nodeChanges: [addChange<Node>({ id: 'x', parentId: 'g', position: { x: 0, y: 0 }, data: {} })] },
      { origin: 'remote' },
    );
    await flow.settle();
    expect(node('x')).not.toHaveProperty('hidden');
  });

  it('a node with a new id keeps what belongs to it', async () => {
    const { flow, run, lines, shown } = await collapsed();
    const group = flow.node('g').data();
    const moved = flow.runtime.nodes.children('g').map((id) => ({ ...flow.node(id).data(), parentId: 'g2' }));
    flow.runtime.transactions.commit({
      nodeChanges: [
        { ...replaceChange<Node>({ ...group, id: 'g2' }), id: 'g' },
        ...moved.map((child) => replaceChange<Node>(child)),
      ],
      edgeChanges: [
        { id: 'in-a', type: 'update', item: { target: 'g2' } },
        { id: 'c-out', type: 'update', item: { source: 'g2' } },
      ],
    });
    await flow.settle();
    expect(shown()).toEqual(['in', 'g2', 'out']);
    expect(lines()).toEqual(['in-g2', 'g2-out']);
    await run('group.expand', { nodes: ['g2'] });
    expect(lines()).toEqual(['in-a', 'a-b', 'b-c', 'c-out']);
  });
});

describe('a copy, made as the clipboard makes it, with new ids and nothing else changed', () => {
  /** Copies nodes with the edges between them. */
  const copy = async ({ flow, page }: Awaited<ReturnType<typeof collapsed>>, ids: readonly string[]) => {
    const named = (id: string) => `${id}*`;
    const isCopied = (id: string | undefined): id is string => id !== undefined && ids.includes(id);
    const nodes = page
      .nodes()
      .filter(({ id }) => isCopied(id))
      .map(({ parentId, ...node }): Node => ({
        ...structuredClone(node),
        id: named(node.id),
        ...(isCopied(parentId) && { parentId: named(parentId) }),
      }));
    const edges = page
      .edges()
      .filter(({ source, target }) => isCopied(source) && isCopied(target))
      .map((edge): Edge => ({
        ...structuredClone(edge),
        id: named(edge.id),
        source: named(edge.source),
        target: named(edge.target),
      }));
    flow.runtime.transactions.commit({ nodeChanges: nodes.map(addChange), edgeChanges: edges.map(addChange) });
    await flow.settle();
  };

  it('of a collapsed group is a collapsed group of its own', async () => {
    const opened = await collapsed();
    await copy(opened, ['in', 'g', 'a', 'b', 'h', 'c']);
    expect(opened.steps).toHaveLength(1);
    expect(opened.shown()).toEqual(['in', 'g', 'out', 'in*', 'g*']);
    expect(opened.lines()).toEqual(['in-g', 'g-out', 'in*-g*']);
    await opened.run('group.expand', { nodes: ['g*'] });
    expect(opened.shown()).toEqual(['in', 'g', 'out', 'in*', 'g*', 'a*', 'b*', 'h*', 'c*']);
    expect(opened.lines()).toEqual(['in-g', 'g-out', 'in*-a*', 'a*-b*', 'b*-c*']);
    expect(opened.node('a*')?.data).toEqual({ label: 'A' });
    await opened.run('group.expand', { nodes: ['g'] });
    expect(opened.node('a')).toEqual(expect.objectContaining(diagram().nodes[2]));
  });

  it('of a node that hides what follows it is that node alone, with the edges as they were seen', async () => {
    const opened = await chain();
    await opened.run('group.collapse', { nodes: ['2'] });
    await copy(opened, ['1', '2']);
    expect(opened.shown()).toEqual(['1', '2', '1*', '2*']);
    expect(opened.node('2*')?.data).toEqual({});
    expect(opened.edge('1-3*')).toEqual({ id: '1-3*', source: '1*', target: '2*' });
    await opened.run('group.expand', { nodes: ['2'] });
    expect(opened.lines()).toEqual(['1-2', '2-3', '1-3', '3-4', '1*-2*', '1*-2*']);

    // With all of it, it is collapsed as well.
    await opened.run('group.collapse', { nodes: ['3'] });
    await copy(opened, ['3', '4']);
    expect(opened.shown()).toEqual(['1', '2', '3', '1*', '2*', '3*']);
    await opened.run('group.expand', { nodes: ['3*'] });
    expect(opened.lines()).toContain('3*-4*');
  });
});

describe('a controlled flow', () => {
  @Component({
    selector: 'app-controlled',
    imports: [WlGrouping, Wireloom],
    template: `<wire-loom
      wlGrouping
      controlled
      [nodes]="nodes()"
      [edges]="edges()"
      (nodeChanges)="changeNodes($event)"
      (edgeChanges)="changeEdges($event)"
    />`,
    encapsulation: ViewEncapsulation.None,
  })
  class Controlled extends Page {
    applies = true;
    changeNodes(changes: NodeChangeset) {
      if (this.applies) this.nodes.update((nodes) => parentsFirst(changes.applyTo(nodes)));
    }
    changeEdges(changes: EdgeChangeset) {
      if (this.applies) this.edges.update((edges) => changes.applyTo(edges));
    }
  }

  it('gets the same changes, and nothing happens when the application does not apply them', async () => {
    const opened = await open(Controlled);
    const before = opened.state();
    expect(await opened.run('group.collapse', { nodes: ['g'] })).toEqual(['g']);
    expect(opened.shown()).toEqual(['in', 'g', 'out']);
    expect(opened.lines()).toEqual(['in-g', 'g-out']);
    expect(await opened.run('group.expand', { nodes: ['g'] })).toEqual(['g']);
    expect(opened.state()).toEqual(before);
    const id = await opened.run<string>('group.create', { nodes: ['in'] });
    expect(opened.node('in')?.parentId).toBe(id);
    expect(await opened.run('group.dissolve', { nodes: [id] })).toEqual([id]);
    await opened.flow.node('in').drag({ x: 220, y: 150 });
    expect(opened.node('in')).toMatchObject({ parentId: 'g', position: { x: 20, y: 50 } });
    expect(validateGraph(opened.page.nodes(), opened.page.edges())).toEqual([]);

    const last = opened.state();
    opened.page.applies = false;
    await opened.run('group.collapse', { nodes: ['g'] });
    await opened.run('group.create', { nodes: ['out'] });
    await opened.run('group.dissolve', { nodes: ['g'] });
    expect(opened.state()).toEqual(last);
  });
});

describe('nodes in a template', () => {
  /** Gives a headless flow the nodes of an array, as the kit does. */
  @Directive({ selector: '[wlFlow][appNodes]' })
  class ArrayNodes implements OnChanges {
    readonly appNodes = model.required<readonly Node[]>();
    private readonly binding = injectFlowRuntime().nodes.connectArray({
      value: this.appNodes,
      initial: signal(undefined),
      write: (nodes) => {
        this.appNodes.set(nodes);
      },
    });

    ngOnChanges(): void {
      this.binding.sync();
    }
  }

  @Component({
    selector: 'app-mixed',
    imports: [ArrayNodes, WlFlow, WlGrouping, WlNode, WlNodeView],
    template: `<div wlFlow wlGrouping #grouping="wlGrouping" [(appNodes)]="nodes">
      @for (node of nodes(); track node.id) {
        <div wlNodeView [id]="node.id"></div>
      }
      <div wlNode id="declared" [(position)]="at" [width]="100" [height]="40"></div>
      <div wlNode id="frame" type="group" [position]="{ x: 0, y: 400 }" [width]="300" [height]="200"></div>
      <div wlNode id="child" parentId="g" [(position)]="childAt" [width]="50" [height]="20"></div>
      <div wlNode id="inside" parentId="frame" [position]="{ x: 20, y: 20 }" [width]="50" [height]="20"></div>
    </div>`,
  })
  class Mixed {
    readonly at = signal({ x: 0, y: 0 });
    readonly childAt = signal({ x: 20, y: 20 });
    readonly nodes = signal<readonly Node[]>([
      { id: 'g', type: 'group', position: { x: 200, y: 0 }, width: 300, height: 200, data: {} },
      { id: 'own', position: { x: 0, y: 100 }, width: 100, height: 40, data: {} },
    ]);
    readonly grouping = viewChild.required(WlGrouping);
  }

  it('are left alone beside the nodes of an array', async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Mixed);
    const flow = FlowHarness.find(fixture);
    await flow.settle();
    const { nodes, selection } = flow.runtime;
    const { at, grouping: ref } = fixture.componentInstance;
    const grouping = ref();
    const before = nodes.list();

    await flow.node('declared').drag({ x: 250, y: 50 });
    expect([at(), nodes.geometry('declared')?.positionAbsolute]).toEqual([
      { x: 250, y: 50 },
      { x: 250, y: 50 },
    ]);
    await flow.node('own').drag({ x: 250, y: 0 });
    expect(nodes.node('own')).toMatchObject({ parentId: 'g', position: { x: 50, y: 100 } });
    await flow.node('own').drag({ x: -250, y: 0 });

    selection.replace({ nodes: ['declared', 'frame'] });
    await flow.settle();
    expect([grouping.canCreate(), grouping.canDissolve(), grouping.canCollapse()]).toEqual([false, false, false]);
    expect([grouping.create(), grouping.collapse(), await grouping.dissolve()]).toEqual([null, [], []]);
    selection.replace({ nodes: [] });
    await flow.settle();
    expect(nodes.list().map(({ id, parentId }) => [id, parentId])).toEqual(
      before.map(({ id, parentId }) => [id, parentId]),
    );

    // What is in a group that goes keeps the position of the template.
    expect(await grouping.dissolve({ nodes: ['g'] })).toEqual(['g']);
    expect(fixture.componentInstance.childAt()).toEqual({ x: 20, y: 20 });

    // A group is made of the others.
    const id = grouping.create({ nodes: ['declared', 'own'] });
    await flow.settle();
    expect(nodes.node('own')?.parentId).toBe(id);
    expect([at(), nodes.geometry('declared')?.positionAbsolute]).toEqual([
      { x: 250, y: 50 },
      { x: 250, y: 50 },
    ]);
  });

  @Component({
    selector: 'app-declared',
    imports: [WlFlow, WlGrouping, WlNode],
    template: `<div wlFlow wlGrouping #grouping="wlGrouping">
      <div wlNode id="g" type="group" [position]="{ x: 200, y: 0 }" [width]="300" [height]="200"></div>
      <div wlNode id="a" [(position)]="at" [width]="100" [height]="40"></div>
    </div>`,
  })
  class Declared {
    readonly at = signal({ x: 0, y: 0 });
    readonly grouping = viewChild.required(WlGrouping);
  }

  it('stay as the template has them', async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Declared);
    const flow = FlowHarness.find(fixture);
    await flow.settle();
    await flow.node('a').drag({ x: 250, y: 50 });
    expect(fixture.componentInstance.at()).toEqual({ x: 250, y: 50 });
    const grouping = fixture.componentInstance.grouping();
    flow.runtime.selection.replace({ nodes: ['a', 'g'] });
    await flow.settle();
    expect([grouping.canCreate(), grouping.create(), grouping.collapse(), await grouping.dissolve()]).toEqual([
      false,
      null,
      [],
      [],
    ]);
  });
});

describe('an agent', () => {
  let tools: ReturnType<typeof injectFlowTools> | undefined;
  @Component({ selector: 'app-agent', template: '' })
  class Agent {
    constructor() {
      tools = injectFlowTools();
    }
  }
  @Component({
    selector: 'app-with-agent',
    imports: [Agent, WlGrouping, Wireloom],
    template: `<wire-loom wlGrouping [(nodes)]="nodes" [(edges)]="edges"><app-agent /></wire-loom>`,
  })
  class WithAgent extends Page {}

  it('has the commands as tools, and what it does is one step of its own', async () => {
    const { flow, steps, node, state } = await open(WithAgent, undefined, [provideWireloom(withAgentTools())]);
    const call = async (name: string, input: unknown = {}) => {
      const result = await tools?.call(name, input);
      await flow.settle();
      return result;
    };
    const before = state();
    steps.length = 0;
    expect(await call('group_collapse', { nodes: ['g', 'nobody'] })).toEqual({ ok: true, result: ['g'] });
    expect(await call('group_expand', { nodes: ['g'] })).toEqual({ ok: true, result: ['g'] });
    expect(state()).toEqual(before);
    const made = await call('group_create', { nodes: ['in'], data: { label: 'New' } });
    expect(made).toMatchObject({ ok: true });
    const id = node('in')?.parentId;
    expect(made).toMatchObject({ result: id });
    expect(await call('group_dissolve', { nodes: [id] })).toEqual({ ok: true, result: [id] });
    expect(steps.map(({ meta }) => meta.origin)).toEqual(Array(4).fill('agent'));
    expect(await call('group_create')).toEqual({ ok: true, result: null });
    expect(await call('group_collapse', { by: 'colour' })).toMatchObject({ ok: false });
  });
});

@Component({
  selector: 'app-on-provider',
  imports: [FlowProvider, WlGrouping, Wireloom],
  template: `<wl-flow-provider wlGrouping><wire-loom [(nodes)]="nodes" [(edges)]="edges" /></wl-flow-provider>`,
})
class OnProvider extends Page {}

@Component({
  selector: 'app-outside',
  imports: [WlGrouping, Wireloom],
  providers: [provideFlow()],
  template: `@if (on) {
      <wire-loom wlGrouping #groups="wlGrouping" [(nodes)]="nodes" [(edges)]="edges" />
      <button type="button" [disabled]="!groups.canCreate()">Group</button>
    } @else {
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" />
    }`,
})
class Outside extends Page {
  on = true;
  readonly flow = injectFlow();
  readonly grouping = injectGrouping();
  readonly can = computed(() => {
    const { canCreate, canDissolve, canCollapse, canExpand } = this.grouping;
    return [canCreate(), canDissolve(), canCollapse(), canExpand()].map(Number).join('');
  });
}

describe('injectGrouping()', () => {
  it('does what the commands do and tells what the selection allows', async () => {
    const { page, flow, root, shown, state } = await open(Outside);
    const { grouping, can } = page;
    const { selection } = flow.runtime;
    const before = state();
    expect(can()).toBe('0000');
    selection.replace({ nodes: ['g'] });
    await flow.settle();
    expect(can()).toBe('1110');
    expect(root.querySelector('button')?.disabled).toBe(false);
    expect(grouping.collapse()).toEqual(['g']);
    expect([can(), grouping.isCollapsed('g'), grouping.isCollapsed('nobody')]).toEqual(['1101', true, false]);
    expect(grouping.expand()).toEqual(['g']);
    grouping.toggle('g');
    expect(shown()).toEqual(['in', 'g', 'out']);
    grouping.toggle('g');
    expect(state()).toEqual(before);
    selection.replace({ nodes: ['out'] });
    expect(can()).toBe('1000');
    selection.replace({ nodes: ['in'] });
    expect(can()).toBe('1010');
    const id = grouping.create();
    expect(selection.nodeIds()).toEqual([id]);
    expect(await grouping.dissolve()).toEqual([id]);
    expect(selection.nodeIds()).toEqual(['in']);
    expect(page.flow.getNodes()).toHaveLength(7);
  });

  it('has nothing to group while the flow has no wlGrouping', async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Outside);
    fixture.componentInstance.on = false;
    fixture.detectChanges();
    const { grouping, can } = fixture.componentInstance;
    grouping.toggle('g');
    expect([can(), grouping.create(), await grouping.dissolve(), grouping.collapse(), grouping.expand()]).toEqual([
      '0000',
      null,
      [],
      [],
      [],
    ]);
    expect(grouping.isCollapsed('g')).toBe(false);
  });

  it('works on <wl-flow-provider>, and ends with the directive', async () => {
    const { run, shown, fixture, flow } = await open(OnProvider);
    await run('group.collapse', { nodes: ['g'] });
    expect(shown()).toEqual(['in', 'g', 'out']);
    const { commands } = flow.runtime;
    fixture.destroy();
    expect(commands.list().some(({ id }) => id.startsWith('group.'))).toBe(false);
  });

  it('needs a flow', () => {
    TestBed.configureTestingModule({});
    expect(() => TestBed.runInInjectionContext(() => injectGrouping())).toThrow();
  });
});

describe('parentsFirst', () => {
  const at = { position: { x: 0, y: 0 }, data: {} };

  it('moves a parent in front of its first child and changes nothing else', () => {
    const nodes: Node[] = [
      { id: '1', ...at },
      { id: 'c', parentId: 'b', ...at },
      { id: '2', ...at },
      { id: 'b', parentId: 'a', ...at },
      { id: 'a', ...at },
    ];
    const ordered = parentsFirst(nodes);
    expect(ordered.map(({ id }) => id)).toEqual(['1', 'a', 'b', 'c', '2']);
    expect(parentsFirst(ordered)).toEqual(ordered);
  });

  it('ends with nodes that are each other’s parent, and with one whose parent is missing', () => {
    const nodes: Node[] = [
      { id: 'a', parentId: 'b', ...at },
      { id: 'b', parentId: 'a', ...at },
      { id: 'c', parentId: 'nobody', ...at },
    ];
    expect(parentsFirst(nodes).map(({ id }) => id)).toEqual(['b', 'a', 'c']);
  });
});
