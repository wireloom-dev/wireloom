import { TestBed } from '@angular/core/testing';
import { Component, ViewEncapsulation } from '@angular/core';
import { Wireloom } from '@wireloom/core';
import { Shapes, open } from './shapes-page.test-d';
import { provideShapeLabels, shapeNodeTypes } from './public-api';

type Opened = Awaited<ReturnType<typeof open<Shapes>>>;

async function doubleClick(opened: Opened, id: string): Promise<void> {
  opened.flow.driver.doubleClick({ x: 50, y: 30 }, { on: opened.node(id) ?? undefined });
  await opened.flow.settle();
}

async function type(opened: Opened, id: string, value: string): Promise<HTMLTextAreaElement> {
  const field = opened.field(id);
  if (!field) throw new Error('no field');
  field.value = value;
  field.dispatchEvent(new Event('input'));
  await opened.flow.settle();
  return field;
}

const press = (target: Element | null, key: string, init: KeyboardEventInit = {}) =>
  target?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));

describe('shape nodes', () => {
  it('draw the outline at the size of the node, with handles on it', async () => {
    const opened = await open(Shapes);
    const a = opened.node('a');
    expect(a?.querySelector('.wl-shape-outline')?.getAttribute('d')).toBe('M 50 0 L 100 30 L 50 60 L 0 30 Z');
    expect(a?.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 100 60');
    expect(
      [...(a?.querySelectorAll<HTMLElement>('.angular-flow__handle') ?? [])].map((handle) => [
        handle.dataset['handleid'],
        handle.style.left,
        handle.style.top,
      ]),
    ).toEqual([
      ['top', '50%', '0%'],
      ['right', '100%', '50%'],
      ['bottom', '50%', '100%'],
      ['left', '0%', '50%'],
    ]);
    expect(a?.querySelector<HTMLElement>('wl-shape-node')?.style.width).toBe('100%');
    // A node without a size gets the one of its type.
    expect(opened.node('b')?.querySelector<HTMLElement>('wl-shape-node')?.style.width).toBe('150px');
    expect(opened.node('b')?.querySelector('.wl-shape-detail')).not.toBeNull();
    expect(opened.text('a')).toBe('Ready?');
  });

  it('take their size from initialWidth and initialHeight as well', async () => {
    const opened = await open(Shapes, (page) => {
      page.nodes.set([
        { id: 'a', type: 'ellipse', position: { x: 0, y: 0 }, initialWidth: 90, initialHeight: 70, data: {} },
      ]);
    });
    const shape = opened.node('a')?.querySelector<HTMLElement>('wl-shape-node');
    expect([shape?.style.width, shape?.style.height]).toEqual(['90px', '70px']);
  });

  it('show text as text, and take colours from the data', async () => {
    const opened = await open(Shapes, (page) => {
      page.nodes.set([
        {
          id: 'a',
          type: 'rectangle',
          position: { x: 0, y: 0 },
          data: { label: '<b>x</b>', fill: 'red', stroke: 'blue', strokeWidth: 3, color: 'green' },
        },
        { id: 'b', type: 'text', position: { x: 0, y: 200 }, data: { label: 7 } },
      ]);
    });
    expect(opened.text('a')).toBe('<b>x</b>');
    expect(opened.node('a')?.querySelector('b')).toBeNull();
    const outline = opened.node('a')?.querySelector<SVGPathElement>('.wl-shape-outline');
    expect([outline?.style.fill, outline?.style.stroke, outline?.style.strokeWidth]).toEqual(['red', 'blue', '3']);
    expect(opened.node('a')?.querySelector<HTMLElement>('.wl-shape-text')?.style.color).toBe('green');
    expect(opened.node('b')?.querySelector('.wl-shape-outline')).toBeNull();
    expect(opened.text('b')).toBe('');
  });

  it('show the resizer while they are selected and may be changed', async () => {
    const opened = await open(Shapes);
    const controls = () => opened.node('a')?.querySelectorAll('.angular-flow__resize-control').length;
    expect(controls()).toBe(0);
    opened.flow.runtime.nodes.updateNode('a', { selected: true });
    await opened.flow.settle();
    expect(controls()).toBe(8);
    opened.page.draggable.set(false);
    opened.page.selectable.set(false);
    await opened.flow.settle();
    expect(controls()).toBe(0);
  });
});

describe('editing the text of a shape', () => {
  it('starts with a double click and keeps the text on blur, as one step of the user', async () => {
    const opened = await open(Shapes);
    await doubleClick(opened, 'a');
    expect(opened.field('a')?.value).toBe('Ready?');
    expect(opened.field('a')?.getAttribute('aria-label')).toBe('Text of the node');
    expect(document.activeElement).toBe(opened.field('a'));
    const field = await type(opened, 'a', 'Go?');
    expect(opened.steps).toEqual([]);
    // A double click in the open field must not put the old text back.
    await doubleClick(opened, 'a');
    expect(field.value).toBe('Go?');
    field.blur();
    await opened.flow.settle();
    expect(opened.field('a')).toBeNull();
    expect(opened.text('a')).toBe('Go?');
    expect(opened.page.nodes()[0]?.data['label']).toBe('Go?');
    expect(opened.steps.map(({ meta }) => [meta.origin, meta.label])).toEqual([['user', 'shapes.text']]);
    opened.flow.runtime.transactions.commit(opened.steps[0]?.inverse ?? {}, { origin: 'history' });
    await opened.flow.settle();
    expect(opened.text('a')).toBe('Ready?');
  });

  it('keeps with Ctrl+Enter and Cmd+Enter, gives up with Escape, and returns the focus to the node', async () => {
    const opened = await open(Shapes);
    await doubleClick(opened, 'a');
    press(await type(opened, 'a', 'one'), 'Enter', { ctrlKey: true });
    await opened.flow.settle();
    expect(opened.text('a')).toBe('one');
    expect(document.activeElement).toBe(opened.node('a'));

    await doubleClick(opened, 'a');
    const field = await type(opened, 'a', 'two');
    // A plain Enter is a new line, and keys of an input method are its own.
    press(field, 'Enter');
    press(field, 'Escape', { isComposing: true });
    await opened.flow.settle();
    expect(opened.field('a')).not.toBeNull();
    press(field, 'Escape');
    await opened.flow.settle();
    expect(opened.field('a')).toBeNull();
    expect(opened.text('a')).toBe('one');

    await doubleClick(opened, 'a');
    press(await type(opened, 'a', 'three'), 'Enter', { metaKey: true });
    await opened.flow.settle();
    expect(opened.text('a')).toBe('three');
    expect(opened.steps).toHaveLength(2);
  });

  it('makes no step when nothing changed', async () => {
    const opened = await open(Shapes);
    await doubleClick(opened, 'b');
    opened.field('b')?.blur();
    await opened.flow.settle();
    expect(opened.steps).toEqual([]);
    expect(opened.page.nodes()[1]?.data).toEqual({});
  });

  it.each(['F2', 'Enter'])('starts with %s on the focused node', async (key) => {
    const opened = await open(Shapes);
    opened.node('a')?.focus();
    press(opened.node('a'), key);
    await opened.flow.settle();
    expect(opened.field('a')).not.toBeNull();
    // No key of the flow runs from the field.
    press(opened.field('a'), 'Backspace');
    press(opened.field('a'), 'a', { ctrlKey: true });
    press(opened.field('a'), 'ArrowRight');
    await opened.flow.settle();
    expect(opened.page.nodes().map(({ id, position, selected }) => [id, position.x, !!selected])).toEqual([
      ['a', 0, false],
      ['b', 300, false],
    ]);
  });

  it('does not start where the flow is locked, and closes without a change when it becomes so', async () => {
    const opened = await open(Shapes);
    await doubleClick(opened, 'a');
    await type(opened, 'a', 'lost');
    opened.page.draggable.set(false);
    opened.page.selectable.set(false);
    await opened.flow.settle();
    expect(opened.field('a')).toBeNull();
    expect(opened.text('a')).toBe('Ready?');
    await doubleClick(opened, 'a');
    press(opened.node('a'), 'F2');
    await opened.flow.settle();
    expect(opened.field('a')).toBeNull();
    expect(opened.steps).toEqual([]);
  });

  it('keeps what was typed when the node leaves the view', async () => {
    const opened = await open(Shapes);
    await doubleClick(opened, 'a');
    await type(opened, 'a', 'kept');
    opened.flow.runtime.nodes.updateNode('a', { hidden: true });
    await opened.flow.settle();
    expect(opened.page.nodes()[0]?.data['label']).toBe('kept');
  });

  it('is a command, which is a tool that says when it cannot', async () => {
    const opened = await open(Shapes);
    const { commands } = opened.flow.runtime;
    expect(await commands.execute('shapes.editText', { node: 'missing' })).toBe(false);
    expect(await commands.execute('shapes.editText', { node: 'a' })).toBe(true);
    await opened.flow.settle();
    expect(opened.field('a')).not.toBeNull();
  });

  it('takes back its command and keys with the last node', async () => {
    const opened = await open(Shapes);
    const { commands, keymap } = opened.flow.runtime;
    const bound = () => keymap.bindings().filter(({ command }) => command === 'shapes.editText').length;
    expect(bound()).toBe(1);
    opened.page.nodes.set(opened.page.nodes().slice(0, 1));
    await opened.flow.settle();
    expect(bound()).toBe(1);
    opened.page.nodes.set([]);
    await opened.flow.settle();
    expect(bound()).toBe(0);
    expect(await commands.execute('shapes.editText', { node: 'a' })).toBeUndefined();
  });

  it('takes the name of its field from a provider', async () => {
    const opened = await open(Shapes, undefined, [provideShapeLabels({ textField: 'Text' })]);
    await doubleClick(opened, 'a');
    expect(opened.field('a')?.getAttribute('aria-label')).toBe('Text');
  });
});

describe('the node types', () => {
  it('are one component under every name', () => {
    expect(new Set(Object.values(shapeNodeTypes)).size).toBe(1);
    expect(Object.keys(shapeNodeTypes)).toContain('cylinder');
  });

  it('can draw a type of the application, as a rectangle', async () => {
    @Component({
      imports: [Wireloom],
      template: `<wire-loom [nodes]="nodes" [nodeTypes]="types" />`,
      encapsulation: ViewEncapsulation.None,
    })
    class Own {
      readonly nodes = [{ id: 'a', type: 'task', position: { x: 0, y: 0 }, data: {} }];
      readonly types = { task: shapeNodeTypes.rectangle };
    }
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(Own);
    await fixture.whenStable();
    const path = (fixture.nativeElement as HTMLElement).querySelector('.wl-shape-outline');
    expect(path?.getAttribute('d')).toContain('M 0 0 L 150 0');
  });
});
