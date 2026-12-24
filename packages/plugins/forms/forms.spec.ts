import type { NodeTypes } from '@wireloom/core';
import { By } from '@angular/platform-browser';
import {
  InNodes,
  ReactiveFields,
  ReactiveNode,
  ReactivePanel,
  SeldomNode,
  SignalFields,
  SignalNode,
  SignalPanel,
  WithStore,
  open,
} from './forms-page.test-d';

afterEach(() => {
  document.body.replaceChildren();
});

describe.each([
  ['injectNodeForm', { task: SignalNode }, SignalFields, SignalPanel, 1],
  // Angular marks the views around a listener of a template, so the render before the write (ADR-0031) runs it too.
  ['bindNodeForm', { task: ReactiveNode }, ReactiveFields, ReactivePanel, 2],
] as const)('%s', (_, nodeTypes: NodeTypes, Fields, Panel, runs) => {
  const inNodes = () => open(InNodes, nodeTypes);
  const fieldsOf = ({ fixture }: Awaited<ReturnType<typeof open>>) =>
    fixture.debugElement.query(By.directive(Fields)).componentInstance as SignalFields | ReactiveFields;

  describe('a field', () => {
    it('shows the data of its node, and the default where there are none', async () => {
      const { field, data } = await inNodes();
      expect(['title', 'count', 'width', 'name'].map((name) => field(name as 'title', 'a').value)).toEqual([
        'Draft',
        '3',
        '10',
        'first',
      ]);
      expect(['title', 'count', 'width', 'name'].map((name) => field(name as 'title', 'b').value)).toEqual([
        'Untitled',
        '1',
        'auto',
        '',
      ]);
      // A default is no edit.
      expect(data('b')).toEqual({});
    });

    it('writes each edit at once, as one transaction of the user with a label', async () => {
      const { type, data, steps } = await inNodes();
      await type('title', 'Draft 2', 'a');
      expect(data()).toEqual({ title: 'Draft 2', count: 3, size: { width: '10' }, name: 'first', other: 'kept' });
      await type('count', '4', 'a');
      await type('width', '20', 'a');
      expect(data()).toMatchObject({ count: 4, size: { width: '20' } });
      await type('title', 'New', 'b');
      expect(data('b')).toEqual({ title: 'New' });
      expect(steps.map(({ meta, nodeChanges }) => [meta.origin, meta.label, nodeChanges])).toEqual([
        ['user', 'edit', [{ id: 'a', type: 'data', data: { title: 'Draft 2' } }]],
        ['user', 'edit', [{ id: 'a', type: 'data', data: { count: 4 } }]],
        ['user', 'edit', [{ id: 'a', type: 'data', data: { size: { width: '20' } } }]],
        ['user', 'edit', [{ id: 'b', type: 'data', data: { title: 'New' } }]],
      ]);
    });

    it('runs the view of its node only', async () => {
      const { type, outside, page, settle } = await inNodes();
      page.nodes.update((nodes) => [
        ...nodes,
        ...Array.from({ length: 20 }, (_each, index) => ({
          id: `more-${index.toString()}`,
          type: 'task',
          position: { x: 0, y: 100 * index },
          data: { title: 'x' },
        })),
      ]);
      await settle();
      outside.take();
      for (const text of ['D', 'Dr', 'Dra']) await type('title', text, 'a');
      expect(outside.take()).toEqual({ a: 3 * runs });
    });
  });

  describe('a change from elsewhere', () => {
    it.each(['remote', 'agent', 'api'] as const)('by %s is in the field, and is not written again', async (origin) => {
      const { field, write, steps, outside } = await inNodes();
      await write({ title: 'Theirs', size: { width: '99' } }, origin);
      expect([field('title', 'a').value, field('width', 'a').value]).toEqual(['Theirs', '99']);
      expect(steps.map(({ meta }) => meta.origin)).toEqual([origin]);
      expect(Object.keys(outside.take())).toEqual(['a']);
    });

    it('and an undo of the own edit, down to the default', async () => {
      const { field, type, undo, steps, data } = await inNodes();
      await type('title', 'New', 'b');
      await undo();
      expect(field('title', 'b').value).toBe('Untitled');
      expect(data('b')).toEqual({});
      expect(steps.map(({ meta }) => meta.origin)).toEqual(['user', 'history']);
    });

    it('is not taken for an edit when the user types before it is rendered', async () => {
      const { field, flow, data, settle } = await inNodes();
      flow.runtime.nodes.updateNodeData('a', { count: 50 });
      const title = field('title', 'a');
      title.value = 'Typed';
      title.dispatchEvent(new Event('input', { bubbles: true }));
      await settle();
      expect(data()).toMatchObject({ title: 'Typed', count: 50 });
      expect(field('count', 'a').value).toBe('50');
    });
  });

  describe('an error', () => {
    it('keeps the value in the field and out of the data, and leaves the other fields alone', async () => {
      const { field, type, data, steps } = await inNodes();
      await type('title', '', 'a');
      await type('count', '7', 'a');
      expect(data()).toMatchObject({ title: 'Draft', count: 7 });
      expect(field('title', 'a').value).toBe('');
      await type('title', 'Good', 'a');
      expect(data()).toMatchObject({ title: 'Good', count: 7 });
      expect(steps).toHaveLength(2);
    });

    it('is still there after a change of another field from elsewhere, and gone after one of this field', async () => {
      const { field, type, write } = await inNodes();
      await type('title', '', 'a');
      await write({ count: 9 });
      expect(field('title', 'a').value).toBe('');
      expect(field('count', 'a').value).toBe('9');
      await write({ title: 'Theirs' });
      expect(field('title', 'a').value).toBe('Theirs');
    });

    it('of the form as a whole holds every edit back, until it is gone', async () => {
      const { type, data, steps } = await inNodes();
      await type('title', 'small', 'a');
      await type('count', '6', 'a');
      await type('width', '30', 'a');
      expect(data()).toMatchObject({ title: 'small', count: 3, size: { width: '10' } });
      await type('count', '5', 'a');
      expect(data()).toMatchObject({ title: 'small', count: 5, size: { width: '30' } });
      expect(steps).toHaveLength(2);
    });

    it('that a server has to find is waited for', async () => {
      const t = await inNodes();
      const { type, data, outside, settle, flow, steps } = t;
      await type('name', 'slow', 'a');
      await flow.settle();
      expect(fieldsOf(t).isPending()).toBe(true);
      expect(data().name).toBe('first');
      outside.answer();
      await settle();
      expect(data().name).toBe('slow');
      await type('name', 'slow and taken', 'a');
      outside.answer();
      await settle();
      expect(fieldsOf(t).isValid()).toBe(false);
      expect(data().name).toBe('slow');
      expect(steps).toHaveLength(1);
    });
  });

  it('keeps what an interceptor refuses in the field, and shows what one has made of it', async () => {
    const { flow, field, type, data } = await inNodes();
    let isLocked = true;
    flow.runtime.transactions.intercept((changes, next) => {
      if (isLocked) return;
      next({
        ...changes,
        nodeChanges: changes.nodeChanges.map((change) =>
          change.type === 'data' ? { ...change, data: { ...change.data, title: 'LOUD' } } : change,
        ),
      });
    });
    await type('title', 'loud', 'a');
    expect(data().title).toBe('Draft');
    expect(field('title', 'a').value).toBe('loud');
    isLocked = false;
    await type('title', 'loud!', 'a');
    expect(data().title).toBe('LOUD');
    expect(field('title', 'a').value).toBe('LOUD');
  });

  it('does not go round in circles with a store that copies everything', async () => {
    const { page, type, field, settle } = await open(WithStore, nodeTypes);
    await type('width', '1', 'a');
    await type('width', '12', 'a');
    await type('title', 'Mine', 'a');
    await settle();
    expect(page.told).toEqual(['data', 'data', 'data']);
    expect(page.nodes()[0]?.data).toMatchObject({ title: 'Mine', size: { width: '12' } });
    expect(field('width', 'a').value).toBe('12');
  });

  it('neither drags the node nor runs a shortcut', async () => {
    const { flow, field, page } = await inNodes();
    await flow.node('a').click();
    expect(flow.node('a').isSelected()).toBe(true);
    const title = field('title', 'a');
    flow.driver.drag({ x: 10, y: 10 }, { x: 90, y: 60 }, { on: title });
    await flow.settle();
    expect(flow.node('a').position()).toEqual({ x: 0, y: 0 });
    title.focus();
    await flow.press('Backspace', 'Delete', 'ArrowRight', 'Escape', ' ');
    expect(page.nodes()).toHaveLength(2);
    expect(flow.node('a').position()).toEqual({ x: 0, y: 0 });
  });

  describe('outside of the node', () => {
    it('follows nodeId to another node, as a form nobody has touched', async () => {
      const t = await open(Panel);
      const { page, field, type, data, steps, settle } = t;
      expect(field('title').value).toBe('Draft');
      await type('title', '');
      expect(fieldsOf(t).isTouched()).toBe(true);
      page.selected.set('b');
      await settle();
      expect(field('title').value).toBe('Untitled');
      expect(fieldsOf(t).isTouched()).toBe(false);
      await type('title', 'Second');
      expect([data('a').title, data('b').title]).toEqual(['Draft', 'Second']);
      page.selected.set(null);
      await settle();
      expect(field('title').value).toBe('Untitled');
      await type('title', 'Nobody');
      page.selected.set('gone');
      await settle();
      await type('title', 'Nobody');
      expect(steps.map(({ meta }) => meta.label)).toEqual(['panel']);
    });
  });
});

it('writes once per pause or per field where the form is told to', async () => {
  const { field, type, data, steps, settle } = await open(InNodes, { task: SeldomNode });
  const leave = async (name: 'name' | 'count') => {
    field(name, 'a').dispatchEvent(new Event('blur'));
    await settle();
  };
  for (const text of ['D', 'Do', 'Don']) await type('title', text, 'a');
  expect(data().title).toBe('Draft');
  await expect.poll(() => data().title).toBe('Don');
  for (const text of ['n', 'na']) await type('name', text, 'a');
  expect(data().name).toBe('first');
  await leave('name');
  expect(data().name).toBe('na');
  for (const text of ['1', '12']) await type('count', text, 'a');
  await leave('count');
  expect(data().count).toBe('12');
  expect(steps).toHaveLength(3);
});
