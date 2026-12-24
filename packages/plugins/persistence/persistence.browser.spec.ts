import { ApplicationRef, Component, ViewEncapsulation, signal } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { WlPersistence, indexedDbAdapter, toSnapshot, type StorageAdapter } from './public-api';

const document_ = {
  nodes: [
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A', list: [1, null, { deep: true }] } },
    { id: 'b', position: { x: 200, y: 50 }, data: {} },
  ],
  edges: [{ id: 'ab', source: 'a', target: 'b' }],
  viewport: { x: 40, y: 50, zoom: 0.5 },
};
const snapshot = toSnapshot(document_);
const forget = (database: string) =>
  new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(database);
    request.onsuccess = resolve;
    request.onerror = reject;
  });

describe('indexedDbAdapter', () => {
  afterEach(async () => {
    await forget('test-flows');
  });

  it('stores, loads, replaces and removes a snapshot', async () => {
    const adapter = indexedDbAdapter('test-flows');
    expect(await adapter.load('one')).toBeUndefined();
    await adapter.save('one', snapshot);
    await adapter.save('two', { ...snapshot, version: 2 });
    expect(await adapter.load('one')).toEqual(snapshot);
    // As another tab sees it.
    expect(await indexedDbAdapter('test-flows').load('two')).toMatchObject({ version: 2 });
    await adapter.save('one', { ...snapshot, version: 3 });
    expect(await adapter.load('one')).toMatchObject({ version: 3 });
    await adapter.remove('one');
    expect(await adapter.load('one')).toBeUndefined();
  });

  it('goes on after somebody has deleted the database', async () => {
    const adapter = indexedDbAdapter('test-flows');
    await adapter.save('one', snapshot);
    await forget('test-flows');
    expect(await adapter.load('one')).toBeUndefined();
    await adapter.save('one', snapshot);
    expect(await adapter.load('one')).toEqual(snapshot);
  });

  it('rejects what it cannot store, and a database it cannot open', async () => {
    const adapter = indexedDbAdapter('test-flows');
    const wrong = { ...snapshot, version: (() => 1) as unknown as number };
    await expect(adapter.save('one', wrong)).rejects.toThrow('could not be cloned');
    await new Promise<void>((resolve) => {
      const request = indexedDB.open('test-newer', 7);
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
    });
    await expect(indexedDbAdapter('test-newer').load('one')).rejects.toMatchObject({ name: 'VersionError' });
    await forget('test-newer');
  });
});

/** Says what is asked of it. */
const asked: string[] = [];
const watched: StorageAdapter = {
  load: (key) => {
    asked.push(`load ${key}`);
    return snapshot;
  },
  save: (key) => {
    asked.push(`save ${key}`);
  },
  remove: () => undefined,
};

@Component({
  selector: 'app-root',
  imports: [WlPersistence, Wireloom],
  template: `<wire-loom
    wlPersistence="page"
    #persistence="wlPersistence"
    style="display: block; width: 800px; height: 600px"
    fitView
    [storageAdapter]="adapter"
    [(nodes)]="nodes"
    [(edges)]="edges"
  />`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class App {
  readonly adapter = watched;
  readonly nodes = signal<Node[]>([{ id: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } }]);
  readonly edges = signal<Edge[]>([]);
}

it('touches no storage on the server, and restores after the hydration without a mismatch', async () => {
  const providers = [provideClientHydration()];
  const local = vi.spyOn(Storage.prototype, 'getItem');
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(App, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  expect(asked).toEqual([]);
  expect(local).not.toHaveBeenCalled();
  expect(html).toContain('Start');

  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const root = document.querySelector('wire-loom');
  const errors = vi.spyOn(console, 'error');
  const app = await bootstrapApplication(App, { providers });
  await app.injector.get(ApplicationRef).whenStable();
  expect(document.querySelector('wire-loom')).toBe(root);
  expect(asked).toEqual(['load page']);
  const page = app.components[0]?.instance as App;
  expect(page.nodes().map(({ id }) => id)).toEqual(['a', 'b']);
  await expect.poll(() => page.nodes().every(({ measured }) => measured)).toBe(true);
  // What was visible, and not what `fitView` makes of the start.
  const viewport = () => document.querySelector<HTMLElement>('.angular-flow__viewport')?.style.transform;
  await expect.poll(viewport).toBe('translate(40px, 50px) scale(0.5)');
  await new Promise((resolve) => setTimeout(resolve, 1200));
  expect(viewport()).toBe('translate(40px, 50px) scale(0.5)');
  // Neither the sizes nor the restore are a change.
  expect(asked).toEqual(['load page']);
  expect(errors).not.toHaveBeenCalled();
  app.destroy();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});
