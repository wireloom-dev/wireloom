import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Wireloom, provideWireloom, type Node } from '@wireloom/core';
import { injectFlowTools, withAgentTools } from '@wireloom/primitives/agent-tools';
import { Page, open } from './dnd-page.test-d';
import { WlDropZone, WlNodeSource } from './public-api';

let tools: ReturnType<typeof injectFlowTools> | undefined;

@Component({
  selector: 'app-tools',
  template: '',
  encapsulation: ViewEncapsulation.None,
})
class Tools {
  constructor() {
    tools = injectFlowTools();
  }
}

@Component({
  imports: [Tools, WlDropZone, WlNodeSource, Wireloom],
  template: `<button type="button" class="source" wlNodeSource="default">Task</button>
    <wire-loom wlDropZone [dropZoneTypes]="['default']" [(nodes)]="nodes" [(edges)]="edges"><app-tools /></wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
class Editor extends Page {
  constructor() {
    super();
    this.nodes.set([{ id: 'group', type: 'group', position: { x: 100, y: 100 }, width: 300, height: 200, data: {} }]);
  }
}

/** A drag of the source, released over the pane. */
async function drop(x: number, y: number) {
  const t = await open(Editor, [provideWireloom(withAgentTools())]);
  const source = t.element('.source');
  const pane = t.element('.angular-flow__pane');
  document.elementFromPoint = () => pane;
  Object.assign(HTMLElement.prototype, { setPointerCapture: () => undefined, hasPointerCapture: () => false });
  const fire = (type: string, clientX: number, clientY: number) => {
    const event = new MouseEvent(type, { bubbles: true, clientX, clientY, buttons: 1 });
    Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } });
    source.dispatchEvent(event);
  };
  fire('pointerdown', 0, 0);
  fire('pointermove', x, y);
  fire('pointerup', x, y);
  await t.settle();
  return { ...t, added: (): Node | undefined => t.page.nodes()[1] };
}

afterEach(() => {
  TestBed.resetTestingModule();
  document.body.replaceChildren();
});

// `wlGrouping` takes a node in when a change says that a drag has let it go. The plugins do not import each other,
// so e2e/examples/dnd.spec.ts shows the two together.
describe('the drop', () => {
  it('is written as a node that appears and is let go there, which is one step', async () => {
    const { flow, added, steps, page, settle } = await drop(150, 180);
    expect(added()).toMatchObject({ position: { x: 150, y: 180 } });
    expect(steps).toHaveLength(1);
    expect(steps[0]?.meta).toMatchObject({ origin: 'user', label: 'drop', gesture: 'node-drag' });
    const seen: unknown[] = [];
    flow.runtime.transactions.intercept((changes, next, meta) => {
      seen.push([meta.gesture, changes.nodeChanges.map((change) => change.type)]);
      next(changes);
    });
    await flow.runtime.commands.execute('dnd.insert');
    await settle();
    expect(seen[0]).toEqual([undefined, ['add']]);
    expect(page.nodes()).toHaveLength(3);
  });

  it('takes back what it did when an interceptor fails', async () => {
    const { fixture, flow, page, settle } = await drop(700, 500);
    flow.runtime.transactions.intercept((changes, next) => {
      if (changes.nodeChanges.some(({ type }) => type === 'position')) throw new Error('broken');
      next(changes);
    });
    const zone = fixture.debugElement.query(By.directive(WlDropZone)).injector.get(WlDropZone);
    await expect(zone.drop({}, { x: 10, y: 10 })).rejects.toThrow('broken');
    await settle();
    expect(page.nodes()).toHaveLength(2);
  });
});

describe('an agent', () => {
  it('can add a node and nothing but a known type, data and a place', async () => {
    const { page, flow, steps, settle } = await drop(700, 500);
    steps.length = 0;
    const call = async (input: unknown) => {
      const result = await tools?.call('dnd_insert', input);
      await settle();
      return result;
    };
    const made = await call({ data: { label: 'From an agent' }, position: { x: 120, y: 130 } });
    expect(made).toEqual({ ok: true, result: page.nodes()[2]?.id });
    // Not dropped by a drag, so a group does not take it in.
    expect(page.nodes()[2]).not.toHaveProperty('parentId');
    expect(steps.map(({ meta }) => meta.origin)).toEqual(['agent']);
    for (const hostile of [
      { type: 'evil' },
      { id: 'group' },
      { parentId: 'group' },
      { style: { position: 'fixed' } },
      { position: { x: 'left', y: 0 } },
      { position: { x: Infinity, y: 0 } },
      { data: 'text' },
    ]) {
      expect(await call(hostile)).toMatchObject({ ok: false });
    }
    expect(page.nodes()).toHaveLength(3);
    const stop = flow.runtime.transactions.intercept((_, next) => {
      next({ nodeChanges: [], edgeChanges: [] });
    });
    expect(await call({})).toEqual({ ok: true, result: null });
    stop();
    flow.runtime.transactions.intercept(() => {
      throw new Error('broken');
    });
    expect(await call({})).toMatchObject({ ok: false });
    expect(page.nodes()).toHaveLength(3);
  });
});
