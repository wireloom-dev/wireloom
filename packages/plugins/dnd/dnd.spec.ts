import { TestBed } from '@angular/core/testing';
import { ID_FACTORY } from '@wireloom/primitives';
import { OnFlow, TwoFlows, open } from './dnd-page.test-d';

/** What lies at each point: jsdom has no layout and no pointer capture. */
let under: Element | null = null;
const captured = new Map<Element, number>();

beforeEach(() => {
  under = null;
  captured.clear();
  document.elementFromPoint = () => under;
  Object.assign(HTMLElement.prototype, {
    setPointerCapture(this: Element, id: number) {
      captured.set(this, id);
    },
    hasPointerCapture(this: Element, id: number) {
      return captured.get(this) === id;
    },
    releasePointerCapture(this: Element) {
      captured.delete(this);
    },
  });
});
afterEach(() => {
  TestBed.resetTestingModule();
  document.body.replaceChildren();
});

interface Pointer {
  readonly pointerId?: number;
  readonly x?: number;
  readonly y?: number;
  readonly button?: number;
  readonly buttons?: number;
  readonly isPrimary?: boolean;
}

function fire(
  target: Element,
  type: string,
  { pointerId = 1, x = 0, y = 0, button = 0, buttons = 1, isPrimary = true }: Pointer = {},
): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button, buttons });
  Object.defineProperties(event, { pointerId: { value: pointerId }, isPrimary: { value: isPrimary } });
  target.dispatchEvent(event);
}

const key = (target: Element, name: string, repeat = false) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: name, repeat, bubbles: true, cancelable: true }));

const preview = () => document.querySelector<HTMLElement>('wl-drag-preview');

/** Presses the source and moves over an element, without letting go. */
function drag(source: Element, over: Element | null, x = 200, y = 100): void {
  fire(source, 'pointerdown');
  under = over;
  fire(source, 'pointermove', { x, y });
}

async function opened() {
  const t = await open(OnFlow);
  const source = t.element('.source');
  const zone = t.element('wire-loom');
  const pane = t.element('.angular-flow__pane');
  return {
    ...t,
    source,
    zone,
    pane,
    drop: async (x: number, y: number, on: Element | null = pane) => {
      drag(source, on, x, y);
      fire(source, 'pointerup', { x, y });
      await t.settle();
      return t.page.nodes().slice(1);
    },
  };
}

describe('dragging with a pointer', () => {
  it('adds the node at the flow position under the pointer, at any zoom, as one step', async () => {
    const { drop, flow, steps, settle } = await opened();
    await flow.runtime.viewport.setViewport({ x: 50, y: -20, zoom: 2 });
    await settle();
    const [node, ...more] = await drop(250, 80);
    expect(node).toMatchObject({ type: 'default', position: { x: 100, y: 50 }, data: { label: 'New' } });
    expect(more).toEqual([]);
    expect(steps.map(({ meta }) => [meta.origin, meta.label])).toEqual([['user', 'drop']]);
    await flow.runtime.viewport.setViewport({ x: 0, y: 0, zoom: 0.5 });
    expect((await drop(250, 80))[1]).toMatchObject({ position: { x: 500, y: 160 } });
  });

  it('snaps to the grid, and the position is the one nodeOrigin speaks of', async () => {
    const { drop, page, settle } = await opened();
    page.snap.set(true);
    page.origin.set([0.5, 0.5]);
    await settle();
    expect((await drop(101, 52))[0]?.position).toEqual({ x: 105, y: 45 });
  });

  it('shows a preview at the pointer, which takes no pointer and is hidden from assistive technology', async () => {
    const { source, zone, pane, flow, settle } = await opened();
    await flow.runtime.viewport.setViewport({ x: 0, y: 0, zoom: 2 });
    fire(source, 'pointerdown');
    fire(source, 'pointermove', { x: 2, y: 1 });
    expect(preview()).toBeNull();
    fire(source, 'pointermove', { x: 30, y: 40 });
    await settle();
    const shown = preview();
    expect(shown?.textContent.trim()).toBe('New');
    expect(shown?.style.pointerEvents).toBe('none');
    expect(shown?.getAttribute('aria-hidden')).toBe('true');
    expect(shown?.hasAttribute('inert')).toBe(true);
    expect(shown?.style.transform).toBe('translate(30px, 40px) scale(1) translate(0%, 0%)');
    expect(zone.hasAttribute('data-wl-drop-over')).toBe(false);
    under = pane;
    fire(source, 'pointermove', { x: 60, y: 40 });
    await settle();
    expect(shown?.style.transform).toBe('translate(60px, 40px) scale(2) translate(0%, 0%)');
    expect(zone.hasAttribute('data-wl-drop-over')).toBe(true);
    under = null;
    fire(source, 'pointermove', { x: 70, y: 40 });
    await settle();
    expect(zone.hasAttribute('data-wl-drop-over')).toBe(false);
  });

  it.each([
    [
      'a release outside',
      (source: Element) => {
        under = null;
        fire(source, 'pointerup', { x: 900, y: 900 });
      },
    ],
    ['Escape', (source: Element) => key(source, 'Escape')],
    [
      'pointercancel',
      (source: Element) => {
        fire(source, 'pointercancel');
      },
    ],
    [
      'a lost capture',
      (source: Element) => {
        fire(source, 'lostpointercapture');
      },
    ],
    [
      'a release that went elsewhere',
      (source: Element) => {
        fire(source, 'pointermove', { x: 210, y: 100, buttons: 0 });
      },
    ],
  ])('leaves no trace after %s', async (_, end) => {
    const { source, zone, pane, page, steps, settle } = await opened();
    drag(source, pane);
    await settle();
    end(source);
    fire(source, 'pointerup', { x: 200, y: 100 });
    await settle();
    expect([preview(), zone.hasAttribute('data-wl-drop-over'), captured.size]).toEqual([null, false, 0]);
    expect([page.nodes().length, steps.length]).toEqual([1, 0]);
  });

  it('keeps Escape from the flow only while it drags', async () => {
    const { source, pane } = await opened();
    const heard: string[] = [];
    const listen = (event: KeyboardEvent) => heard.push(event.key);
    document.addEventListener('keydown', listen);
    key(source, 'Escape');
    drag(source, pane);
    key(source, 'Escape');
    document.removeEventListener('keydown', listen);
    expect(heard).toEqual(['Escape']);
  });

  it('follows one pointer only, and the main button only', async () => {
    const { source, element, pane, page, settle } = await opened();
    fire(source, 'pointerdown', { button: 2 });
    fire(source, 'pointerdown', { isPrimary: false });
    fire(source, 'pointermove', { x: 100 });
    expect(preview()).toBeNull();
    drag(source, pane);
    fire(element('.other'), 'pointerdown', { pointerId: 2, isPrimary: false });
    fire(source, 'pointerdown', { pointerId: 3 });
    fire(source, 'pointermove', { pointerId: 3, x: 500 });
    fire(source, 'pointerup', { pointerId: 3, x: 500 });
    fire(source, 'pointercancel', { pointerId: 3 });
    await settle();
    expect(document.querySelectorAll('wl-drag-preview')).toHaveLength(1);
    expect(page.nodes()).toHaveLength(1);
  });

  it('leaves no trace when the source or the flow goes away midway', async () => {
    const { source, zone, pane, page, steps, settle } = await opened();
    drag(source, pane);
    await settle();
    page.source.set(false);
    await settle();
    expect([preview(), zone.hasAttribute('data-wl-drop-over')]).toEqual([null, false]);
    page.source.set(true);
    await settle();
    const next = document.querySelector('.source');
    if (!next) throw new Error('no source');
    drag(next, pane);
    page.shown.set(false);
    await settle();
    fire(next, 'pointerup', { x: 200, y: 100 });
    await settle();
    expect([preview(), page.nodes().length, steps.length]).toEqual([null, 1, 0]);
  });

  it('does not take what a disabled button, a disabled zone or the list of types refuses', async () => {
    const { source, drop, page, settle } = await opened();
    page.types.set(['input']);
    await settle();
    expect(await drop(100, 100)).toEqual([]);
    page.types.set(undefined);
    page.disabled.set(true);
    await settle();
    expect(await drop(100, 100)).toEqual([]);
    page.disabled.set(false);
    source.setAttribute('disabled', '');
    expect(await drop(100, 100)).toEqual([]);
    key(source, 'Enter');
    source.click();
    await settle();
    expect(page.nodes()).toHaveLength(1);
  });

  it('gives the changes to a controlled application, which decides', async () => {
    const { drop, page, settle } = await opened();
    page.controlled.set(true);
    await settle();
    page.changes.length = 0;
    await drop(100, 100);
    // The node, and that it was let go where it is.
    expect(page.changes).toHaveLength(2);
  });

  it('takes a long press for its own while pressed', async () => {
    const { source } = await opened();
    const menu = () => source.dispatchEvent(new MouseEvent('contextmenu', { cancelable: true }));
    expect(menu()).toBe(true);
    fire(source, 'pointerdown');
    expect(menu()).toBe(false);
  });
});

describe('the keyboard', () => {
  it('is reachable, has a role and the name of its content', async () => {
    const { source, element } = await opened();
    expect([source.getAttribute('role'), source.getAttribute('tabindex'), source.style.touchAction]).toEqual([
      null,
      null,
      'none',
    ]);
    const other = element('.other');
    expect([other.getAttribute('role'), other.getAttribute('tabindex')]).toEqual(['menuitem', '-1']);
  });

  it('adds a node in the middle of the viewport, beside the ones that are there, and announces it', async () => {
    const { source, page, flow, settle, steps } = await opened();
    const { width, height } = flow.runtime.viewport.size();
    await flow.runtime.viewport.setViewport({ x: 0, y: 0, zoom: 2 });
    for (let time = 0; time < 3; time += 1) {
      // A click without a pointer, which is what Enter makes of a button.
      source.click();
      await settle();
    }
    const centre = { x: width / 4, y: height / 4 };
    expect(
      page
        .nodes()
        .slice(1)
        .map(({ position }) => position),
    ).toEqual([centre, { x: centre.x + 20, y: centre.y + 20 }, { x: centre.x + 40, y: centre.y + 40 }]);
    expect(steps).toHaveLength(3);
    expect(flow.runtime.announcer.message()).toContain('Added');
  });

  it('adds with Enter and Space on an element that is no button, once for a held key', async () => {
    const { element, page, settle, announcement } = { ...(await opened()), announcement: '' };
    page.announcement.set(announcement);
    page.snap.set(true);
    await settle();
    const other = element('.other');
    key(other, 'Enter');
    await settle();
    key(other, ' ');
    await settle();
    key(other, 'Enter', true);
    key(other, 'x');
    await settle();
    const added = page.nodes().slice(1);
    expect(added.map(({ type }) => type)).toEqual(['input', 'input']);
    const [first, second] = added.map(({ position }) => position);
    expect([(first?.x ?? 1) % 15, (first?.y ?? 1) % 15]).toEqual([0, 0]);
    expect((second?.x ?? 0) - (first?.x ?? 0)).toBe(30);
  });

  it('leaves the keys of a button to the browser', async () => {
    const { source } = await opened();
    const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    source.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    source.dispatchEvent(new MouseEvent('click', { detail: 1 }));
    expect(document.querySelectorAll('.angular-flow__node')).toHaveLength(1);
  });
});

describe('the command dnd.insert', () => {
  it('is a tool with a strict schema, and a call of an agent is one step of the agent', async () => {
    const { page, flow, steps, settle } = await opened();
    const tool = () => flow.runtime.commands.list().find(({ id }) => id === 'dnd.insert')?.tool;
    expect(tool()?.inputSchema).toMatchObject({
      additionalProperties: false,
      properties: { type: { maxLength: 100 } },
    });
    page.types.set(['input', 'task']);
    await settle();
    expect(tool()?.inputSchema).toMatchObject({
      properties: { type: { enum: ['input', 'task'] } },
      required: ['type'],
    });
    expect(await flow.runtime.commands.execute('dnd.insert', { type: 'other' })).toBeNull();
    expect(await flow.runtime.commands.execute('dnd.insert')).toBeNull();
    expect(await flow.runtime.commands.execute('dnd.insert', { type: 'task', position: { x: 5, y: 7 } })).toEqual(
      expect.any(String),
    );
    await settle();
    expect(page.nodes()[1]).toMatchObject({ type: 'task', position: { x: 5, y: 7 }, data: {} });
    expect(steps).toHaveLength(1);
  });

  it('takes the ids of the application, never one that is there, and says when nothing was added', async () => {
    const { page, flow, settle } = await open(OnFlow, [{ provide: ID_FACTORY, useValue: () => 'a' }]);
    expect(await flow.runtime.commands.execute('dnd.insert')).toBe('a-2');
    expect(await flow.runtime.commands.execute('dnd.insert', { id: 'mine' } as object)).toBe('mine');
    flow.runtime.transactions.intercept((_, next) => {
      next({ nodeChanges: [], edgeChanges: [] });
    });
    expect(await flow.runtime.commands.execute('dnd.insert')).toBeNull();
    page.disabled.set(true);
    await settle();
    expect(flow.runtime.commands.canExecute('dnd.insert')()).toBe(false);
  });
});

describe('several flows', () => {
  async function two() {
    const t = await open(TwoFlows, [], 'first');
    const [first, second] = [...t.root.querySelectorAll<HTMLElement>('wire-loom')];
    if (!first || !second) throw new Error('two flows');
    return { ...t, first, second, pane: (flow: Element) => flow.querySelector('.angular-flow__pane') };
  }

  const drop = (source: Element, on: Element | null) => {
    drag(source, on);
    fire(source, 'pointerup', { x: 200, y: 100 });
  };

  it('adds to the flow that is under the pointer, or to the target alone', async () => {
    const { element, first, second, pane, page, settle } = await two();
    drop(element('.source'), pane(second));
    drop(element('.second'), pane(first));
    await settle();
    expect([page.nodes().length, page.others().length]).toEqual([1, 1]);
    drop(element('.second'), pane(second));
    drop(element('.source'), element('.beside'));
    await settle();
    expect([page.nodes().length, page.others().length]).toEqual([2, 2]);
    element('.second').click();
    element('.source').click();
    element('.inside').click();
    await settle();
    expect([page.nodes().length, page.others().length]).toEqual([4, 3]);
  });

  it('has a preview of the application, told whether it is over a zone', async () => {
    const { element, first, pane, settle } = await two();
    drag(element('.shown'), pane(first));
    await settle();
    expect(preview()?.textContent.trim()).toBe('input true');
  });

  it('adds nothing when the item is dropped on a panel or the minimap', async () => {
    const { element, flow, page, settle } = await two();
    const panel = element('.inside');
    const end = flow.runtime.elements.register(panel, { kind: 'panel' });
    flow.runtime.input.hitTest = () => ({ part: { kind: 'panel' }, boundaries: new Set() }) as never;
    drop(element('.source'), panel);
    await settle();
    end();
    expect(page.nodes()).toHaveLength(1);
  });

  it('adds nothing from the keyboard where the type is refused, or where there is no zone', async () => {
    const { element, settle, page } = await two();
    page.types.set([]);
    element('.source').click();
    await settle();
    expect(page.nodes()).toHaveLength(2);
  });
});
