import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ManualClock, provideWireloomTesting } from '@wireloom/primitives/testing';
import { Component, ViewEncapsulation } from '@angular/core';
import { Wireloom, provideFlow } from '@wireloom/core';
import {
  Controlled,
  Inside,
  MemoryAdapter,
  OnFlow,
  OnProvider,
  diagramOf,
  open,
  settled,
} from './persistence-page.test-d';
import {
  injectPersistence,
  localStorageAdapter,
  toSnapshot,
  type FlowSnapshot,
  type StoredDocument,
} from './public-api';

beforeEach(() => {
  // A problem is told in the console in development.
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

const viewport = { x: 0, y: 0, zoom: 1 };
/** Another diagram than the one of the pages. */
const other = toSnapshot({
  nodes: [{ id: 'z', position: { x: 7, y: 8 }, data: { label: 'Z' } }],
  edges: [],
  viewport: { x: 30, y: 40, zoom: 0.5 },
});
const idsOf = (page: Pick<OnFlow, 'nodes'>) => page.nodes().map(({ id }) => id);
const saves = ({ calls }: Pick<MemoryAdapter, 'calls'>) => calls.filter((call) => call.startsWith('save'));

describe('save and restore', () => {
  it('gives back the same flow', async () => {
    const { page, flow, persistence, adapter } = await open(OnFlow);
    await flow.node('a').drag({ x: 40, y: 30 });
    void flow.runtime.viewport.setViewport({ x: 11, y: 12, zoom: 1.5 });
    const before = diagramOf(page);
    expect(await persistence.save()).toBe(true);
    expect(adapter.stored.get('one')).toMatchObject({ version: 1, viewport: { x: 11, y: 12, zoom: 1.5 } });

    flow.runtime.nodes.setNodes([]);
    flow.runtime.edges.setEdges([]);
    void flow.runtime.viewport.setViewport(viewport);
    await flow.settle();
    expect(page.nodes()).toEqual([]);

    expect(await persistence.restore()).toBe(true);
    await flow.settle();
    expect(diagramOf(page)).toEqual(before);
    expect(flow.viewport()).toEqual({ x: 11, y: 12, zoom: 1.5 });
    expect(persistence.error()).toBeUndefined();
  });

  it('works through a provider', async () => {
    const { page, flow, persistence, adapter } = await open(OnProvider, (_, storage) => {
      storage.stored.set('one', other);
    });
    await flow.settle();
    expect(idsOf(page)).toEqual(['z']);
    await flow.node('z').drag({ x: 10, y: 0 });
    await flow.advance(1000);
    expect(saves(adapter)).toHaveLength(1);
    expect(persistence.unsaved()).toBe(false);
  });

  it('leaves the viewport alone when asked to, and answers false when there is nothing', async () => {
    const { page, flow, persistence, adapter } = await open(OnFlow);
    expect(await persistence.restore()).toBe(false);
    adapter.stored.set('one', other);
    expect(await persistence.restore({ viewport: false })).toBe(true);
    await flow.settle();
    expect(idsOf(page)).toEqual(['z']);
    expect(flow.viewport()).toEqual(viewport);
  });

  it('is one transaction, which undo can take back when somebody has asked for it', async () => {
    const { flow, persistence, adapter } = await open(OnFlow);
    adapter.stored.set('one', other);
    const heard: unknown[] = [];
    flow.runtime.events.on('transaction', ({ meta }) => {
      if (meta.label !== 'measure') heard.push(meta);
    });
    await persistence.restore();
    expect(heard).toEqual([{ origin: 'api', label: 'persistence.restore' }]);
  });

  it('loads a snapshot of an older version after its migrations', async () => {
    const { page, flow, persistence } = await open(OnFlow, (mine, storage) => {
      mine.version.set(2);
      mine.migrations.set({
        1: ({ nodes, ...rest }: StoredDocument) => ({
          ...rest,
          nodes: nodes.map((node) => ({ ...node, data: { title: (node['data'] as { label: string }).label } })),
        }),
      });
      storage.stored.set('one', other);
    });
    await flow.settle();
    expect(page.nodes()[0]?.data).toEqual({ title: 'Z' });
    await persistence.save();
    expect(page.adapter()).toMatchObject({ stored: new Map([['one', expect.objectContaining({ version: 2 })]]) });
  });

  it('removes what is stored and leaves the flow', async () => {
    const { page, persistence, adapter, flow } = await open(OnFlow);
    await persistence.save();
    await flow.node('a').drag({ x: 10, y: 0 });
    expect(await persistence.remove()).toBe(true);
    await flow.advance(1000);
    expect(adapter.stored.size).toBe(0);
    expect(idsOf(page)).toEqual(['a', 'group', 'child']);
  });

  it('emits to a controlled flow, which decides', async () => {
    const { page, flow, persistence, adapter } = await open(Controlled, (_, storage) => {
      storage.stored.set('one', other);
    });
    await flow.settle();
    expect(page.heard).not.toEqual([]);
    expect(page.nodes().map(({ id }) => id)).toEqual(['a', 'group', 'child']);
    // Such a flow commits nothing, so it does not know that something has changed.
    page.nodes.update((nodes) => nodes.slice(0, 1));
    persistence.saveSoon();
    await flow.advance(1000);
    expect(adapter.stored.get('one')).toMatchObject({ nodes: [{ id: 'a' }] });
  });
});

describe('what is not in order', () => {
  it.each([
    ['is broken', { ...other, nodes: [...other.nodes, { id: 'broken' }] }, 'invalid'],
    ['is from a newer version', { ...other, version: 9 }, 'newer'],
    ['is something else', { hello: 1 }, 'invalid'],
  ])('is not taken over when it %s, and is not overwritten', async (_name, stored, code) => {
    const errors: string[] = [];
    const { page, flow, persistence, adapter } = await open(OnFlow, (_, storage) => {
      storage.stored.set('one', stored);
    });
    flow.runtime.events.on('flowError', (error) => errors.push(error.code));
    expect(persistence.error()?.code).toBe(code);
    expect(idsOf(page)).toEqual(['a', 'group', 'child']);
    expect(page.edges()).toHaveLength(1);

    await flow.node('a').drag({ x: 10, y: 0 });
    await flow.advance(60_000);
    expect(adapter.stored.get('one')).toBe(stored);
    expect(persistence.unsaved()).toBe(true);
    // Until somebody says so.
    expect(await persistence.save()).toBe(true);
    expect(persistence.error()).toBeUndefined();
    expect(persistence.unsaved()).toBe(false);
    await flow.node('a').drag({ x: 10, y: 0 });
    await flow.advance(1000);
    expect(saves(adapter)).toHaveLength(2);
  });

  it('is refused by the flow as a whole', async () => {
    const { page, flow, persistence, adapter } = await open(OnFlow);
    adapter.stored.set('one', other);
    const stop = flow.runtime.transactions.intercept(() => {
      throw new Error('locked');
    });
    expect(await persistence.restore()).toBe(false);
    stop();
    expect(persistence.error()).toMatchObject({ code: 'invalid', cause: new Error('locked') });
    expect(idsOf(page)).toEqual(['a', 'group', 'child']);
    expect(flow.viewport()).toEqual(viewport);
  });
});

describe('the autosave', () => {
  it('saves once after a drag of many frames, and not before it has ended', async () => {
    const { flow, adapter, persistence } = await open(OnFlow);
    const { driver } = flow;
    const { element } = flow.node('a');
    driver.down({ x: 75, y: 20 }, { on: element });
    for (let step = 1; step <= 30; step += 1) {
      driver.move({ x: 75 + step * 4, y: 20 });
      await flow.advance(100);
    }
    expect(saves(adapter)).toEqual([]);
    driver.up();
    await flow.settle();
    expect(persistence.unsaved()).toBe(true);
    await flow.advance(999);
    expect(saves(adapter)).toEqual([]);
    await flow.advance(1);
    expect(saves(adapter)).toEqual(['save one']);
    expect((adapter.stored.get('one') as FlowSnapshot).nodes[0]?.position.x).toBeGreaterThan(100);
    expect(persistence.unsaved()).toBe(false);
    await flow.advance(60_000);
    expect(saves(adapter)).toHaveLength(1);
  });

  it('waits for a pause, but not forever', async () => {
    const { flow, adapter } = await open(OnFlow);
    for (let step = 0; step < 6; step += 1) {
      flow.runtime.nodes.updateNodeData('a', { step });
      await flow.advance(900);
    }
    expect(saves(adapter)).toEqual([]);
    for (let step = 0; step < 6; step += 1) {
      flow.runtime.nodes.updateNodeData('a', { step: -step });
      await flow.advance(900);
    }
    expect(saves(adapter)).toHaveLength(1);
  });

  it('saves every kind of change, and nothing for a selection, a measurement or its own restore', async () => {
    const { flow, adapter, persistence } = await open(OnFlow, (_, storage) => {
      storage.stored.set(
        'one',
        toSnapshot({ nodes: [...other.nodes, { id: 'y', position: { x: 300, y: 0 }, data: {} }], edges: [], viewport }),
      );
    });
    const { nodes, edges } = flow.runtime;
    await flow.advance(60_000);
    await persistence.restore();
    await flow.node('z').click();
    nodes.updateNode('y', { measured: { width: 1, height: 1 } });
    await flow.advance(60_000);
    expect(saves(adapter)).toEqual([]);
    expect(persistence.unsaved()).toBe(false);

    const changes = [
      () => {
        nodes.updateNode('z', { position: { x: 1, y: 1 } });
      },
      () => {
        edges.addEdges({ id: 'zy', source: 'z', target: 'y' });
      },
      () => {
        nodes.setNodes((list) => [...list].reverse());
      },
      () => {
        nodes.updateNode('z', { width: 77 });
      },
      () => {
        edges.setEdges([]);
      },
    ];
    for (const [index, change] of changes.entries()) {
      change();
      await flow.advance(1000);
      expect(saves(adapter)).toHaveLength(index + 1);
    }
  });

  it('does nothing when it is off, and starts without loading when it is turned on', async () => {
    const { page, flow, adapter, persistence } = await open(OnFlow, (mine, storage) => {
      mine.auto.set(false);
      storage.stored.set('one', other);
    });
    await flow.node('a').drag({ x: 10, y: 0 });
    await flow.advance(60_000);
    expect(adapter.calls).toEqual([]);
    expect(persistence.unsaved()).toBe(true);
    page.auto.set(true);
    await flow.settle();
    expect(adapter.calls).toEqual([]);
    await flow.node('a').drag({ x: 10, y: 0 });
    await flow.advance(1000);
    expect(adapter.calls).toEqual(['save one']);
  });

  it('saves what waits when the page is hidden or the flow is destroyed', async () => {
    const { flow, fixture, adapter } = await open(OnFlow);
    await flow.node('a').drag({ x: 10, y: 0 });
    window.dispatchEvent(new Event('pagehide'));
    expect(saves(adapter)).toHaveLength(1);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(saves(adapter)).toHaveLength(1);
    await flow.node('a').drag({ x: 10, y: 0 });
    fixture.destroy();
    expect(saves(adapter)).toHaveLength(2);
    expect((adapter.stored.get('one') as FlowSnapshot).nodes).toHaveLength(3);
  });

  it('shows the application that the storage is full, and tries again with the next change', async () => {
    const { flow, adapter, persistence } = await open(OnFlow);
    const heard: string[] = [];
    flow.runtime.events.on('flowError', ({ code, message }) => heard.push(`${code}: ${message}`));
    adapter.failure = new DOMException('It is full.', 'QuotaExceededError');
    await flow.node('a').drag({ x: 10, y: 0 });
    await flow.advance(1000);
    expect(persistence.error()).toMatchObject({ code: 'storage', cause: adapter.failure });
    expect(heard).toEqual(['persistence: The storage does not work: QuotaExceededError: It is full.']);
    expect(persistence.unsaved()).toBe(true);
    adapter.failure = undefined;
    await flow.node('a').drag({ x: 10, y: 0 });
    await flow.advance(1000);
    expect(persistence.error()).toBeUndefined();
    expect(persistence.unsaved()).toBe(false);
  });

  it('says so when something in the diagram cannot be stored', async () => {
    const { flow, adapter, persistence } = await open(OnFlow);
    flow.runtime.nodes.updateNodeData('a', { when: new Date(0) });
    await flow.advance(1000);
    expect(persistence.error()).toMatchObject({ code: 'data' });
    expect(saves(adapter)).toEqual([]);
  });
});

describe('a slow storage', () => {
  it('gets one snapshot after the other, and only the last of those that wait', async () => {
    const { flow, adapter, persistence } = await open(OnFlow);
    adapter.slow = true;
    const saveWith = (label: string) => {
      flow.runtime.nodes.updateNodeData('a', { label });
      return persistence.save();
    };
    const results = [saveWith('first'), saveWith('second'), saveWith('third')];
    await settled();
    expect(saves(adapter)).toHaveLength(1);
    expect(persistence.unsaved()).toBe(true);
    await adapter.release();
    expect(saves(adapter)).toHaveLength(2);
    expect(adapter.stored.get('one')).toMatchObject({ nodes: [{ data: { label: 'first' } }, {}, {}] });
    await adapter.release();
    expect(await Promise.all(results)).toEqual([true, true, true]);
    expect(adapter.stored.get('one')).toMatchObject({ nodes: [{ data: { label: 'third' } }, {}, {}] });
    expect(saves(adapter)).toHaveLength(2);
    expect(persistence.unsaved()).toBe(false);
  });

  it('gets what waits at once when the page is closed', async () => {
    const { flow, adapter, persistence } = await open(OnFlow);
    adapter.slow = true;
    void persistence.save();
    await flow.node('a').drag({ x: 10, y: 0 });
    window.dispatchEvent(new Event('pagehide'));
    expect(saves(adapter)).toHaveLength(2);
  });

  it('is read after the save that runs, and only the last load counts', async () => {
    const { page, flow, adapter, persistence } = await open(OnFlow);
    adapter.slow = true;
    void persistence.save();
    const restored = persistence.restore();
    await settled();
    expect(adapter.calls.slice(-1)).toEqual(['save one']);
    await adapter.release();
    expect(adapter.calls.slice(-1)).toEqual(['load one']);
    expect(persistence.loading()).toBe(true);
    // Another key while the first one is on its way.
    adapter.stored.set('two', other);
    page.key.set('two');
    await flow.settle();
    await adapter.release();
    expect(await restored).toBe(false);
    expect(persistence.loading()).toBe(true);
    await adapter.release();
    await flow.settle();
    expect(idsOf(page)).toEqual(['z']);
    expect(persistence.loading()).toBe(false);
  });

  it('gets no save while it loads, and what was changed meanwhile when there was nothing', async () => {
    const { flow, adapter, persistence } = await open(OnFlow, (_, storage) => {
      storage.slow = true;
    });
    await flow.node('a').drag({ x: 10, y: 0 });
    await flow.advance(5000);
    // The start of the page would replace what is on its way.
    expect(await persistence.save()).toBe(false);
    expect(adapter.calls).toEqual(['load one']);
    await adapter.release();
    expect(persistence.loading()).toBe(false);
    await flow.advance(1000);
    expect(adapter.calls).toEqual(['load one', 'save one']);
  });

  it('does not reach a flow that is gone', async () => {
    const { fixture, page, adapter, persistence } = await open(OnFlow, (_, storage) => {
      storage.slow = true;
      storage.stored.set('one', other);
    });
    fixture.destroy();
    await adapter.release();
    expect(idsOf(page)).toEqual(['a', 'group', 'child']);
    expect(await persistence.save()).toBe(false);
    expect(await persistence.restore()).toBe(false);
    expect(await persistence.remove()).toBe(false);
  });
});

describe('another key', () => {
  it('stores what waits under the old one, even when the application has filled the flow already', async () => {
    const { page, flow, adapter, persistence } = await open(OnFlow);
    await flow.node('a').drag({ x: 10, y: 0 });
    page.nodes.set([{ id: 'new', position: { x: 0, y: 0 }, data: {} }]);
    page.edges.set([]);
    page.key.set('two');
    await flow.settle();
    await settled();
    expect((adapter.stored.get('one') as FlowSnapshot).nodes.map(({ id }) => id)).toEqual(['a', 'group', 'child']);
    expect(idsOf(page)).toEqual(['new']);
    expect(persistence.unsaved()).toBe(false);
    await flow.advance(60_000);
    expect(adapter.stored.has('two')).toBe(false);
  });
});

describe('localStorageAdapter', () => {
  it('stores and loads the same snapshot, and removes it', async () => {
    const { flow, persistence, page } = await open(OnFlow, (mine) => {
      mine.adapter.set(localStorageAdapter());
    });
    const before = diagramOf(page);
    expect(await persistence.save()).toBe(true);
    expect(JSON.parse(localStorage.getItem('one') ?? '')).toMatchObject({ type: 'wireloom/flow', version: 1 });
    flow.runtime.nodes.setNodes([]);
    expect(await persistence.restore()).toBe(true);
    await flow.settle();
    expect(diagramOf(page)).toEqual(before);
    expect(await persistence.remove()).toBe(true);
    expect(localStorage.getItem('one')).toBeNull();
    expect(await persistence.restore()).toBe(false);
  });

  it('tells about a text that is no JSON', async () => {
    localStorage.setItem('one', '{');
    const { persistence } = await open(OnFlow, (mine) => {
      mine.adapter.set(localStorageAdapter());
    });
    expect(persistence.error()?.code).toBe('storage');
    localStorage.clear();
  });
});

describe('injectPersistence', () => {
  @Component({
    imports: [Inside, Wireloom],
    providers: [provideFlow()],
    template: `<wire-loom [nodes]="nodes()"><app-inside /></wire-loom>`,
    encapsulation: ViewEncapsulation.None,
  })
  class Without {
    readonly nodes = signal([]);
    readonly persistence = injectPersistence();
  }

  it('does nothing without wlPersistence', async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting({ clock: new ManualClock() })] });
    const fixture = TestBed.createComponent(Without);
    await fixture.whenStable();
    const { persistence } = fixture.componentInstance;
    persistence.saveSoon();
    expect([persistence.loading(), persistence.unsaved(), persistence.error()]).toEqual([false, false, undefined]);
    expect(await Promise.all([persistence.save(), persistence.restore(), persistence.remove()])).toEqual([
      false,
      false,
      false,
    ]);
  });
});
