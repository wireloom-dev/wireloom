import { Component, ViewEncapsulation } from '@angular/core';
import { injectNodeContext } from '@wireloom/core';
import { bound, event, open, surface } from './surface-page.test-d';
import { flowCatalog } from './public-api';

let taskRuns: string[] = [];

@Component({
  selector: 'app-task',
  template: `{{ label() }}`,
  encapsulation: ViewEncapsulation.None,
})
class Task {
  private readonly node = injectNodeContext();
  protected label(): string {
    taskRuns.push(this.node.id());
    return String(this.node.data()['label']);
  }
}

const three = {
  nodes: { a: { label: 'A', type: 'task' }, b: { label: 'B', type: 'task' }, c: { label: 'C', type: 'task' } },
  edges: { ab: { source: 'a', target: 'b' }, bc: { source: 'b', target: 'c' } },
};

describe('the catalog', () => {
  it('has an id, the schema of Flow beside the basic components, and instructions', () => {
    const catalog = flowCatalog({
      id: 'urn:example:mine',
      nodeTypes: { task: Task },
      limits: { nodes: 20 },
      instructions: 'The data of a task has due.',
    });
    expect(catalog.id).toBe('urn:example:mine');
    expect(catalog.protocolVersion).toBe('1.0');
    const document = JSON.stringify(catalog.toJson());
    for (const name of ['Flow', 'Card', 'Text', 'onNodeClick', 'positions', 'The nodes: a list']) {
      expect(document).toContain(name);
    }
    expect(catalog.instructions).toContain('Node types besides the default one: task.');
    expect(catalog.instructions).toContain('At most 20 nodes and 1000 edges.');
    expect(catalog.instructions).toMatch(/The data of a task has due\.$/);
    expect(flowCatalog().instructions).toContain('There is one node type');
    expect(flowCatalog({ edgeTypes: { pulse: Task } }).instructions).toContain('simplebezier, pulse.');
  });
});

describe('a scripted agent', () => {
  it('shows a diagram whose data stands in the component', async () => {
    const { flow, root } = await open(
      surface(
        {
          nodes: [
            { id: 'a', label: 'A' },
            { id: 'b', label: { '@path': '/name' } },
          ],
          edges: [{ source: 'a', target: 'b' }],
          direction: 'LR',
          interactive: false,
        },
        { name: 'From the model' },
      ),
    );
    expect(flow.nodeIds()).toEqual(['a', 'b']);
    expect(flow.edgeIds()).toHaveLength(1);
    expect(root.textContent).toContain('From the model');
    expect(flow.node('b').position().x).toBeGreaterThan(flow.node('a').position().x);
    expect(flow.node('a').element.classList).not.toContain('draggable');
  });

  it('updates it through the data model, one node at a time', async () => {
    taskRuns = [];
    const { flow, root, update } = await open(surface(bound, three), { nodeTypes: { task: Task } });
    const before = flow.runtime.nodes.list();
    const edges = flow.runtime.edges.list();
    taskRuns = [];
    await update('/nodes/b/label', 'New');
    expect(root.textContent).toContain('New');
    expect(new Set(taskRuns)).toEqual(new Set(['b']));
    const after = flow.runtime.nodes.list();
    expect([after[0] === before[0], after[1] === before[1], after[2] === before[2]]).toEqual([true, false, true]);
    expect(flow.runtime.edges.list()).toBe(edges);

    await update('/nodes/d', { label: 'D' });
    await update('/edges/cd', { source: 'c', target: 'd' });
    expect(flow.nodeIds()).toEqual(['a', 'b', 'c', 'd']);
    expect(flow.edgeIds()).toEqual(['ab', 'bc', 'cd']);
    await update('/nodes/d');
    expect(flow.nodeIds()).toEqual(['a', 'b', 'c']);
    expect(flow.edgeIds()).toEqual(['ab', 'bc']);
  });

  it('updates an item of a list, and one without nodes yet', async () => {
    const { flow, root, update } = await open(surface(bound));
    expect(flow.nodeIds()).toEqual([]);
    await update('/nodes', [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ]);
    await update('/nodes/1/label', 'New');
    expect(root.textContent).toContain('New');
    await update('/nodes/0');
    expect(flow.nodeIds()).toEqual(['b']);
  });

  it('follows the component when the agent sends it again', async () => {
    const { flow, send, update } = await open(surface(bound, { ...three, others: { x: { label: 'X' } } }));
    await send({ id: 'root', component: 'Flow', nodes: { '@path': '/others' }, direction: 'LR' });
    expect(flow.nodeIds()).toEqual(['x']);
    await update('/others/y', { label: 'Y' });
    expect(flow.nodeIds()).toEqual(['x', 'y']);
    await update('/nodes/a/label', 'nobody looks');
    expect(flow.nodeIds()).toEqual(['x', 'y']);
  });

  it('ends when the agent takes the surface away', async () => {
    const { actions, errors, flow, root, remove, thrown } = await open(
      surface({ ...bound, onSelectionChange: event('chosen') }, three),
    );
    // The selection would be told after a short quiet time, in which the surface goes.
    await flow.node('a').click();
    await remove();
    expect(root.querySelector('wire-loom')).toBeNull();
    expect([actions, errors, thrown]).toEqual([[], [], []]);
  });

  it('gives a node type its data as the agent sent it', async () => {
    const data = { child: 'word', content: 'text', children: ['x'], trigger: 1 };
    const { flow } = await open(surface(bound, { nodes: { a: { type: 'task', data } } }), {
      nodeTypes: { task: Task },
    });
    expect(flow.node('a').data().data).toEqual(data);
  });
});

describe('a component as the content of a node', () => {
  const card = [
    { id: 'card', component: 'Card', child: 'text' },
    { id: 'text', component: 'Text', text: 'In a card' },
  ];

  it('is rendered inside the node', async () => {
    const { flow } = await open(surface({ ...bound, children: ['card'] }, { nodes: { a: { slot: 'card' } } }, card));
    expect(flow.node('a').element.querySelector('[data-a2ui-id="card"]')).not.toBeNull();
  });

  it('is not when the flow does not have it as a child, or the catalog does not know it', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { flow, root } = await open(
      surface(
        { ...bound, children: ['strange'] },
        { nodes: { a: { slot: 'card', label: 'Only a label' }, b: { slot: 'strange' } } },
        [...card, { id: 'strange', component: 'Iframe', src: 'https://example.com' }],
      ),
    );
    expect(root.querySelector('[data-a2ui-id="card"]')).toBeNull();
    expect(flow.node('a').element.textContent.trim()).toBe('Only a label');
    expect(flow.node('b').element.textContent.trim()).toBe('');
    expect(root.querySelector('iframe')).toBeNull();
    error.mockRestore();
  });
});

describe('what the user does', () => {
  it('goes to the agent with plain values beside the ones it has asked for', async () => {
    const { flow, actions } = await open(
      surface(
        {
          ...bound,
          onNodeClick: event('open', { order: { '@path': '/order' } }),
          onConnect: event('join'),
          onNodeMove: event('move'),
        },
        { ...three, order: 7 },
      ),
    );
    await flow.node('a').click();
    await flow.node('a').dragTo({ x: 300, y: 10 });
    await flow.connect({ source: 'c', target: 'a' });
    await flow.advance(1000);
    expect(actions).toEqual([
      { name: 'open', context: { nodeId: 'a', order: 7 } },
      { name: 'move', context: { nodes: [{ id: 'a', x: 300, y: 10 }] } },
      { name: 'join', context: { source: 'c', target: 'a' } },
    ]);
  });

  it('sends nothing the agent has not asked for', async () => {
    const { flow, actions, data } = await open(surface(bound, three));
    await flow.node('a').click();
    await flow.node('a').drag({ x: 30, y: 30 });
    await flow.advance(1000);
    expect(actions).toEqual([]);
    expect(data('/positions')).toBeUndefined();
  });

  it('is in the data model before the action goes out', async () => {
    const { flow, actions, data } = await open(
      surface(
        {
          ...bound,
          positions: { '@path': '/places' },
          selected: { '@path': '/selected' },
          onSelectionChange: event('chosen', { all: { '@path': '/selected' } }),
          onNodeMove: event('move', { all: { '@path': '/places' } }),
        },
        three,
      ),
    );
    await flow.node('b').click();
    await flow.advance(1000);
    expect(data('/selected')).toEqual(['b']);
    await flow.node('b').dragTo({ x: 200, y: 50 });
    await flow.settle();
    expect(data('/places')).toEqual({ b: { x: 200, y: 50 } });
    expect(flow.node('b').position()).toEqual({ x: 200, y: 50 });
    expect(actions).toEqual([
      { name: 'chosen', context: { nodeIds: ['b'], edgeIds: [], all: ['b'] } },
      { name: 'move', context: { nodes: [{ id: 'b', x: 200, y: 50 }], all: { b: { x: 200, y: 50 } } } },
    ]);
  });

  it('selects and moves what the agent selects and moves', async () => {
    const { flow, actions, update } = await open(
      surface(
        {
          ...bound,
          positions: { '@path': '/places' },
          selected: { '@path': '/selected' },
          onSelectionChange: event('x'),
        },
        { ...three, selected: ['a'] },
      ),
    );
    expect(flow.node('a').isSelected()).toBe(true);
    await update('/selected', ['c']);
    await update('/places/c', { x: 1, y: 2 });
    expect([flow.node('a').isSelected(), flow.node('c').isSelected()]).toEqual([false, true]);
    expect(flow.node('c').position()).toEqual({ x: 1, y: 2 });
    await flow.advance(1000);
    expect(actions).toEqual([]);
  });

  it('runs a function of the catalog that the agent names as an action, and sends no event for it', async () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    const { flow, actions, thrown } = await open(
      surface(
        { ...bound, onNodeClick: { functionCall: { '@call': 'openUrl', args: { url: 'https://example.com/' } } } },
        three,
      ),
    );
    await flow.node('a').click();
    await vi.waitFor(() => {
      expect(opened).toHaveBeenCalledTimes(1);
    });
    expect(opened.mock.calls[0]?.[0]).toBe('https://example.com/');
    expect([actions, thrown]).toEqual([[], []]);
    opened.mockRestore();
  });

  it('tells the agent when its action does not work', async () => {
    const { flow, actions, errors, thrown } = await open(
      surface({ ...bound, onNodeClick: { functionCall: { '@call': 'nobodyKnowsIt' } } }, three),
    );
    const before = errors.length;
    await flow.node('a').click();
    await vi.waitFor(() => {
      expect(errors.length).toBeGreaterThan(before);
    });
    expect(JSON.stringify(errors)).toContain('nobodyKnowsIt');
    expect([actions, thrown]).toEqual([[], []]);
  });
});

describe('what is wrong with a diagram', () => {
  it('goes to the agent once', async () => {
    const { flow, errors, update } = await open(
      surface(bound, { nodes: { a: { label: 'A' } }, edges: { ax: { source: 'a', target: 'x' } } }),
    );
    const own = () => errors.filter((error) => String(Reflect.get(error as object, 'code')).startsWith('FLOW'));
    await flow.advance(1000);
    await update('/nodes/a/label', 'Other');
    await flow.advance(5000);
    expect(own()).toEqual([
      {
        code: 'FLOW_INCOMPLETE',
        surfaceId: 's',
        message: 'Left out of the diagram: /edges/ax: there is no node "x".',
      },
    ]);
  });
});
