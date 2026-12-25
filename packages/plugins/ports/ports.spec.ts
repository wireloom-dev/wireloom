import type { HandleType } from '@wireloom/kernel';
import { provideWireloom, withGuards } from '@wireloom/core';
import {
  InGerman,
  OnFlow,
  OnProvider,
  WithoutRules,
  connection,
  edge,
  node,
  open,
  types,
  type Page,
} from './ports-page.test-d';
import type { PortRefusal } from './public-api';

type Opened = Awaited<ReturnType<typeof open<Page>>>;

const middle = ({ flow, handle }: Opened, id: string, type: HandleType) => {
  const { x, y } = handle(id, type).position();
  const { x: left, y: top, zoom } = flow.viewport();
  return { x: x * zoom + left, y: y * zoom + top };
};

/** Drags the end of an edge to the handle of that type of another node, and stays there. */
async function grab(t: Opened, id: string, end: HandleType, to: string): Promise<void> {
  const anchor = t.root.querySelector(`[data-id="${id}"] .angular-flow__edgeupdater-${end}`);
  if (!anchor) throw new Error(`No anchor of ${id}.`);
  const start = middle(t, t.flow.edge(id).data()[end], end);
  t.flow.driver.down(start, { on: anchor });
  t.flow.driver.move({ x: start.x + 5, y: start.y + 5 }, { on: undefined });
  t.flow.driver.move(middle(t, to, end), { on: t.handle(to, end).element });
  await t.flow.settle();
}

const attribute = (t: Opened, id: string, type: HandleType, name: string) =>
  t.handle(id, type).element.getAttribute(`data-wl-port${name}`);

describe.each([
  ['on the flow', OnFlow],
  ['on the provider', OnProvider],
] as const)('wlPorts %s', (_, page) => {
  it('refuses a type that does not fit, and says why, on the page and to a screen reader', async () => {
    const t = await open<Page>(page);
    expect(t.ports().refusal()).toBeNull();
    await t.drag('txt', 'num');
    expect(t.connected()).toEqual([]);
    expect(t.ports().refusal()).toEqual({
      reason: 'type',
      connection: connection('txt', 'num'),
      handle: { nodeId: 'num', handleId: 'in', type: 'target' },
      source: { type: 'text', max: undefined },
      target: { type: 'number', max: 1 },
      message: 'Not connected: Text does not fit Number.',
    } satisfies PortRefusal);
    expect(t.root.querySelector('.why')?.textContent).toBe('Not connected: Text does not fit Number.');
    expect(t.said()).toBe('Not connected: Text does not fit Number.');
  });

  it('refuses one connection more than a port takes', async () => {
    const t = await open<Page>(page);
    await t.drag('int', 'num');
    await t.drag('int2', 'num');
    expect(t.connected()).toEqual(['int>num']);
    expect(t.ports().refusal()).toMatchObject({ reason: 'full', max: 1, handle: { nodeId: 'num', type: 'target' } });
    expect(t.said()).toBe('Not connected: this port takes no more than 1 connection.');
  });
});

describe('types', () => {
  it.each([
    ['int', 'whole', true, 'the same type'],
    ['int', 'num', true, 'a type the target accepts'],
    ['num', 'whole', false, 'not the other way round'],
    ['txt', 'any', true, 'its own type beside a star'],
    ['int', 'any', true, 'every type, for a star'],
  ])('%s to %s: %s, %s', async (source, target, isAllowed) => {
    const t = await open(OnFlow);
    await t.drag(source, target);
    expect(t.connected()).toEqual(isAllowed ? [`${source}>${target}`] : []);
    expect(t.ports().refusal() === null).toBe(isAllowed);
  });

  it('that the flow does not know fit themselves, also with the name of a property of every object', async () => {
    const t = await open(OnFlow, (page) => {
      page.nodes.set([
        node('a', 0, { out: 'constructor' }),
        node('b', 200, { in: 'constructor' }),
        node('c', 400, { in: 'date' }),
      ]);
    });
    await t.drag('a', 'b');
    await t.drag('a', 'c');
    expect(t.connected()).toEqual(['a>b']);
    expect(t.said()).toBe('Not connected: constructor does not fit date.');
  });

  it('do not concern a handle that is no port', async () => {
    const t = await open(OnFlow, (page) => {
      page.nodes.set([
        { id: 'plain', position: { x: 0, y: 0 }, data: {} },
        node('num', 300, { in: 'number', max: 1 }),
        node('int', 600, { out: 'integer' }),
      ]);
    });
    await t.flow.node('plain').handle('source').connectTo(t.handle('num', 'target'));
    expect(t.connected()).toEqual(['plain>num']);
    await t.drag('int', 'num');
    expect(t.ports().refusal()).toMatchObject({ reason: 'full' });
  });

  it('may change while the flow runs, and leave the edges alone that are there', async () => {
    const t = await open(OnFlow, ({ edges }) => {
      edges.set([edge('int', 'any')]);
    });
    t.page.types.set({ ...types, text: {} });
    await t.flow.settle();
    expect(t.connected()).toEqual(['int>any']);
    await t.drag('int2', 'any');
    expect(t.connected()).toEqual(['int>any']);
  });
});

describe('the maximum', () => {
  it('counts an edge without a handle id at the first handle, as the flow draws it', async () => {
    const t = await open(OnFlow, ({ edges }) => {
      edges.set([{ id: 'e', source: 'int', target: 'num' }]);
    });
    expect(attribute(t, 'num', 'target', '-full')).toBe('');
    await t.drag('int2', 'num');
    expect(t.connected()).toEqual(['int>num']);
  });

  it('is free again when an edge goes', async () => {
    const t = await open(OnFlow, ({ edges }) => {
      edges.set([edge('int', 'num')]);
    });
    await t.flow.edge('int-num').delete();
    expect(attribute(t, 'num', 'target', '-full')).toBeNull();
    await t.drag('int2', 'num');
    expect(t.connected()).toEqual(['int2>num']);
  });

  it('holds for a source as well, and for a handle that is both in loose mode', async () => {
    const t = await open(OnFlow, (page) => {
      page.mode.set('loose');
      page.edges.set([{ id: 'back', source: 'num', sourceHandle: 'in', target: 'whole', targetHandle: 'in' }]);
    });
    await t.drag('int', 'num');
    expect(t.connected()).toEqual(['num>whole']);
    expect(t.ports().refusal()).toMatchObject({ reason: 'full', handle: { nodeId: 'num', handleId: 'in' } });
    await t.handle('num', 'target').connectTo(t.handle('whole', 'target'));
    expect(t.ports().refusal()).toMatchObject({ reason: 'full', max: 1 });
  });
});

describe('a drag', () => {
  it('says why while it is over the port, and forgets it beside the port and at the next connection', async () => {
    const t = await open(OnFlow);
    const { driver } = t.flow;
    driver.down(middle(t, 'txt', 'source'), { on: t.handle('txt', 'source').element });
    driver.move(middle(t, 'num', 'target'), { on: t.handle('num', 'target').element });
    await t.flow.settle();
    expect(t.ports().refusal()?.reason).toBe('type');
    // Not while the pointer passes: only what was tried is announced.
    expect(t.said()).toBe('');
    driver.move({ x: 500, y: 400 }, { on: undefined });
    expect(t.ports().refusal()).toBeNull();
    driver.up();
    expect(t.ports().refusal()).toBeNull();
    await t.drag('txt', 'num');
    expect(t.ports().refusal()).not.toBeNull();
    await t.drag('int', 'num');
    expect(t.ports().refusal()).toBeNull();
  });

  it('is asked again before the edge is written, because another participant can be faster', async () => {
    const t = await open(OnFlow);
    const { driver, runtime } = t.flow;
    driver.down(middle(t, 'int', 'source'), { on: t.handle('int', 'source').element });
    driver.move(middle(t, 'num', 'target'), { on: t.handle('num', 'target').element });
    runtime.transactions.transact(
      () => {
        runtime.edges.addEdges(edge('int2', 'num'));
      },
      { origin: 'remote' },
    );
    driver.up();
    await t.flow.settle();
    expect(t.connected()).toEqual(['int2>num']);
    expect(t.ports().refusal()?.reason).toBe('full');
    expect(t.said()).toContain('no more than 1');
  });
});

describe('two clicks', () => {
  it('ask the same rules', async () => {
    const t = await open(OnFlow);
    await t.handle('txt', 'source').click();
    expect(attribute(t, 'num', 'target', '-fits')).toBe('false');
    await t.handle('num', 'target').click();
    expect(t.connected()).toEqual([]);
    expect(t.ports().refusal()).toMatchObject({ reason: 'type', connection: connection('txt', 'num') });
    expect(t.said()).toContain('Text does not fit Number');
    await t.handle('int', 'source').click();
    expect(t.ports().refusal()).toBeNull();
    await t.handle('num', 'target').click();
    expect(t.connected()).toEqual(['int>num']);
    expect(t.ports().refusal()).toBeNull();
  });
});

describe('moving an end of an edge', () => {
  const prepare = ({ edges, nodes }: Page): void => {
    edges.set([edge('int', 'num'), edge('int2', 'full')]);
    nodes.update((all) => [...all, node('full', 1200, { in: 'number', max: 1 })]);
  };

  it('does not count the edge against its own maximum', async () => {
    const t = await open(OnFlow, prepare);
    // Its source goes from one integer to another; the target is full with this very edge.
    await grab(t, 'int-num', 'source', 'int2');
    expect(attribute(t, 'int2', 'source', '-fits')).toBe('true');
    t.flow.driver.up();
    await t.flow.settle();
    expect(t.connected()).toEqual(['int2>full', 'int2>num']);
    expect(t.ports().refusal()).toBeNull();
  });

  it('refuses a type that does not fit and a port that is full', async () => {
    const t = await open(OnFlow, prepare);
    await grab(t, 'int-num', 'source', 'txt');
    expect(t.ports().refusal()?.reason).toBe('type');
    t.flow.driver.up();
    await t.flow.settle();
    expect(t.said()).toContain('Text does not fit Number');
    await grab(t, 'int-num', 'target', 'full');
    t.flow.driver.up();
    await t.flow.settle();
    expect(t.connected()).toEqual(['int>num', 'int2>full']);
    expect(t.ports().refusal()?.reason).toBe('full');
    // The edge is not left out any more.
    expect(t.ports().explain(connection('int2', 'num'))?.reason).toBe('full');
    expect(t.ports().explain(edge('int', 'num'))).toBeNull();
  });

  it('is asked again before the edge is written', async () => {
    const t = await open(OnFlow, prepare);
    await grab(t, 'int-num', 'target', 'whole');
    t.page.types.set({ ...types, integer: {} });
    t.page.nodes.update((all) => all.map((each) => (each.id === 'whole' ? { ...each, data: { in: 'date' } } : each)));
    await t.flow.settle();
    t.flow.driver.up();
    await t.flow.settle();
    expect(t.connected()).toEqual(['int>num', 'int2>full']);
  });
});

describe('beside the rules of the application', () => {
  it('a connection needs both', async () => {
    const asked: string[] = [];
    const t = await open(
      OnFlow,
      (page) => {
        page.valid.set(({ source }) => source !== 'int2');
      },
      [
        provideWireloom(
          withGuards({
            canConnect: ({ target }) => {
              asked.push(target);
              return target !== 'whole';
            },
          }),
        ),
      ],
    );
    await t.drag('int2', 'num');
    await t.drag('int', 'whole');
    expect(t.connected()).toEqual([]);
    // The application has refused, and the ports have nothing to say about it.
    expect(t.ports().refusal()).toBeNull();
    expect(t.said()).toBe('');
    await t.drag('txt', 'num');
    expect(t.connected()).toEqual([]);
    expect(t.ports().refusal()?.reason).toBe('type');
    await t.drag('int', 'num');
    expect(t.connected()).toEqual(['int>num']);
    expect(new Set(asked)).toEqual(new Set(['num', 'whole']));
  });

  it('edges the application writes itself are not checked', async () => {
    const t = await open(OnFlow);
    t.flow.runtime.edges.addEdges([edge('txt', 'num'), edge('int', 'num')]);
    await t.flow.settle();
    expect(t.connected()).toEqual(['txt>num', 'int>num']);
  });
});

describe('the attributes for a stylesheet', () => {
  it('have the type, and whether the port is full and fits the connection being made', async () => {
    const t = await open(OnFlow, ({ edges }) => {
      edges.set([edge('int2', 'num')]);
    });
    expect(attribute(t, 'int', 'source', '')).toBe('integer');
    expect(attribute(t, 'num', 'target', '')).toBe('number');
    expect(attribute(t, 'num', 'target', '-full')).toBe('');
    expect(attribute(t, 'any', 'target', '-full')).toBeNull();
    expect(attribute(t, 'any', 'target', '-fits')).toBeNull();
    t.flow.driver.down(middle(t, 'int', 'source'), { on: t.handle('int', 'source').element });
    t.flow.driver.move({ x: 500, y: 400 }, { on: undefined });
    await t.flow.settle();
    expect(['num', 'any', 'whole'].map((id) => attribute(t, id, 'target', '-fits'))).toEqual(['false', 'true', 'true']);
    expect(attribute(t, 'int2', 'source', '-fits')).toBe('false');
    expect(attribute(t, 'int', 'source', '-fits')).toBeNull();
    t.flow.driver.up();
    await t.flow.settle();
    expect(attribute(t, 'any', 'target', '-fits')).toBeNull();
  });

  it('follow the data of the node', async () => {
    const t = await open(OnFlow);
    t.flow.runtime.nodes.updateNodeData('num', { in: 'text' });
    await t.flow.settle();
    expect(attribute(t, 'num', 'target', '')).toBe('text');
    await t.drag('txt', 'num');
    expect(t.connected()).toEqual(['txt>num']);
  });
});

it('portOf says what a handle is without wlPort', async () => {
  const t = await open(OnFlow, (page) => {
    page.nodes.set([
      { id: 'a', position: { x: 0, y: 0 }, data: { kind: 'text' } },
      { id: 'b', position: { x: 300, y: 0 }, data: { kind: 'number' } },
      { id: 'c', position: { x: 600, y: 0 }, data: {} },
      node('txt', 900, { in: 'text' }),
    ]);
    page.portOf.set((handle, { data }) =>
      data['kind'] ? { type: data['kind'] as string, max: handle.type === 'target' ? 1 : undefined } : undefined,
    );
  });
  const connect = (source: string, target: string) =>
    t.flow.node(source).handle('source').connectTo(t.flow.node(target).handle('target'));
  await connect('a', 'b');
  expect(t.ports().refusal()?.reason).toBe('type');
  await connect('a', 'c');
  await connect('c', 'b');
  expect(t.connected()).toEqual(['a>c', 'c>b']);
  // `wlPort` has the first word.
  await t.flow.node('a').handle('source').connectTo(t.handle('txt', 'target'));
  expect(t.connected()).toHaveLength(3);
});

it('portMessage has the words, and an empty text is not said', async () => {
  const t = await open(InGerman);
  await t.drag('txt', 'num');
  expect(t.said()).toBe('Passt nicht: Text');
  await t.drag('int', 'num');
  await t.drag('int2', 'num');
  expect(t.connected()).toEqual(['int>num']);
  // The kit says the connection. The refusal after it has no words, so that stays.
  expect(t.said()).toBe('Connected int to num');
});

it('without wlPorts nothing is refused, and with its end the rules end', async () => {
  const t = await open(WithoutRules);
  expect(t.ports().refusal()).toBeNull();
  expect(t.ports().explain(connection('txt', 'num'))).toBeNull();
  await t.drag('txt', 'num');
  expect(t.connected()).toEqual(['txt>num']);
  expect(attribute(t, 'num', 'target', '')).toBe('number');
  expect(attribute(t, 'num', 'target', '-full')).toBeNull();
});
