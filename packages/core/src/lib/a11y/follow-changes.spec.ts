// What the kit says about a selection, a connection and a deletion, and where the focus goes when its element does.
import { Component, signal, viewChild } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { FlowEvents, SelectionState, ViewportState, WlFlow, provideWireloom, withMessages } from '@wireloom/primitives';
import { render, testNode } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';

@Component({
  selector: 'app-page',
  imports: [Wireloom],
  template: `<wire-loom
    id="f"
    [(nodes)]="nodes"
    [(edges)]="edges"
    [disableKeyboardA11y]="silent()"
    (connect)="connected.push($event)"
  />`,
})
class Page {
  readonly nodes = signal<Node[]>([
    testNode('a', 0, 0),
    testNode('b', 0, 100),
    testNode('c', 0, 200, { focusable: false }),
    testNode('d', 0, 300),
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'ab', source: 'a', target: 'b' },
    { id: 'ad', source: 'a', target: 'd' },
  ]);
  readonly silent = signal(false);
  readonly connected: unknown[] = [];
  readonly events = viewChild.required(WlFlow, { read: FlowEvents });
  readonly selection = viewChild.required(WlFlow, { read: SelectionState });
  readonly viewport = viewChild.required(WlFlow, { read: ViewportState });
}

/** The page in the document, where the focus and the keys are real. */
async function open(providers: Parameters<typeof render>[1] = [], change?: (page: Page) => void) {
  const { component, element, fixture, host } = await render(Page, providers);
  document.body.append(host);
  onTestFinished(() => {
    host.remove();
  });
  change?.(component);
  component.viewport().setSize({ width: 800, height: 600 });
  await fixture.whenStable();
  const at = (id: string) => element(`[data-id="${id}"]`);
  const press = async (key: string): Promise<void> => {
    for (const type of ['keydown', 'keyup']) {
      // The key is released on what has the focus by then.
      const target = document.activeElement ?? document.body;
      target.dispatchEvent(
        new KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true, composed: true }),
      );
    }
    await fixture.whenStable();
  };
  return {
    page: component,
    fixture,
    element,
    press,
    focus: (id: string) => {
      at(id).focus();
    },
    focused: () => document.activeElement?.getAttribute('data-id') ?? document.activeElement?.localName,
    said: () => host.querySelector('[aria-live]')?.textContent.trim(),
  };
}

describe('the live region', () => {
  it('says what the keyboard selects and deselects', async () => {
    const { focus, press, said } = await open();
    expect(said()).toBe('');
    focus('a');
    await press('Enter');
    expect(said()).toBe('Selected nodes: 1, edges: 0');
    await press('Escape');
    expect(said()).toBe('Selected nodes: 0, edges: 0');
  });

  it('says where a node was moved to, also when it was selected in the same frame', async () => {
    const { page, element, fixture, focus, said } = await open();
    focus('b');
    const tap = (key: string): void => {
      for (const type of ['keydown', 'keyup']) {
        element('[data-id="b"]').dispatchEvent(
          new KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true, composed: true }),
        );
      }
    };
    tap('Enter');
    // It is selected and drawn, and that is said in the next frame.
    for (let turn = 0; turn < 5; turn++) await Promise.resolve();
    expect(element('[data-id="b"]').classList).toContain('selected');
    expect(said()).toBe('');
    tap('ArrowRight');
    await fixture.whenStable();
    expect(page.nodes()[1]?.position).toEqual({ x: 5, y: 100 });
    expect(said()).toBe('Moved selected node right. New position, x: 5, y: 100');
  });

  it('says nothing about what is selected at the start or by the program', async () => {
    const { page, fixture, said } = await open([], ({ nodes }) => {
      nodes.update((all) => all.map((node) => ({ ...node, selected: node.id === 'a' })));
    });
    expect(said()).toBe('');
    page.selection().replace({ nodes: ['b'] });
    await fixture.whenStable();
    expect(said()).toBe('');
  });

  it('says what was deleted, and not that nothing is selected any more', async () => {
    const { focus, press, said } = await open();
    focus('a');
    await press('Enter');
    await press('Backspace');
    expect(said()).toBe('Deleted nodes: 1, edges: 2');
  });

  it('says what was connected', async () => {
    const { page, fixture, said } = await open();
    page.events().emit('connect', { source: 'b', sourceHandle: null, target: 'd', targetHandle: null });
    await fixture.whenStable();
    expect(said()).toBe('Connected b to d');
  });

  it('takes every text from the messages', async () => {
    const { page, fixture, focus, press, said } = await open([
      provideWireloom(
        withMessages({
          'selection.ariaLiveMessage': ({ nodes, edges }) => `gewählt ${String(nodes)} ${String(edges)}`,
          'connect.ariaLiveMessage': ({ source, target }) => `verbunden ${source} ${target}`,
          'delete.ariaLiveMessage': ({ nodes, edges }) => `gelöscht ${String(nodes)} ${String(edges)}`,
        }),
      ),
    ]);
    focus('ab');
    await press('Enter');
    expect(said()).toBe('gewählt 0 1');
    await press('Backspace');
    expect(said()).toBe('gelöscht 0 1');
    page.events().emit('connect', { source: 'a', sourceHandle: null, target: 'b', targetHandle: null });
    await fixture.whenStable();
    expect(said()).toBe('verbunden a b');
  });
});

describe('the focus of a deleted element', () => {
  it('goes to the next one that takes it, then to the one before', async () => {
    const { focus, focused, press } = await open();
    focus('b');
    await press('Enter');
    await press('Backspace');
    // `c` cannot have the focus.
    expect(focused()).toBe('d');
    await press('Enter');
    await press('Backspace');
    expect(focused()).toBe('a');
  });

  it('goes to the flow when there is no other', async () => {
    const { page, element, focus, focused, press } = await open();
    focus('ab');
    await press('Enter');
    await press('Backspace');
    expect(focused()).toBe('ad');
    await press('Enter');
    await press('Backspace');
    expect(page.edges()).toEqual([]);
    expect(document.activeElement).toBe(element('wire-loom'));
    expect(element('wire-loom').tabIndex).toBe(-1);
  });

  it('stays where it is when another element was deleted', async () => {
    const { page, fixture, focus, focused } = await open();
    focus('a');
    page.selection().replace({ nodes: ['b'] });
    page.events().emit('delete', { nodes: [testNode('b', 0, 100)], edges: [] });
    await fixture.whenStable();
    expect(focused()).toBe('a');
  });

  it('goes on when the browser took it because the element was removed, before the deletion is told', async () => {
    const { page, fixture, element, focus, focused } = await open();
    focus('a');
    page.nodes.update((nodes) => nodes.slice(1));
    await fixture.whenStable();
    // Chromium does this while the element is removed. The DOM of the unit tests does not.
    element('wire-loom').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    page.events().emit('delete', { nodes: [testNode('a', 0, 0)], edges: [] });
    expect(focused()).toBe('b');
  });

  it('is not taken back from where the user went before the deletion', async () => {
    const { page, element, focus, focused } = await open();
    focus('a');
    element('[data-id="a"]').blur();
    page.events().emit('delete', { nodes: [testNode('a', 0, 0)], edges: [] });
    expect(focused()).toBe('body');
  });

  it('is left to the browser when a pointer has put it there', async () => {
    const { focus, focused, press, element } = await open();
    vi.spyOn(element('[data-id="a"]'), 'matches').mockReturnValue(false);
    element('[data-id="a"]').click();
    focus('a');
    await press('Backspace');
    expect(focused()).toBe('body');
  });
});

it('leaves all of it alone with disableKeyboardA11y', async () => {
  const { page, fixture, focus, focused, press, said } = await open([], ({ silent }) => {
    silent.set(true);
  });
  focus('a');
  page.selection().replace({ nodes: ['a'] });
  await fixture.whenStable();
  await press('Backspace');
  expect([focused(), said()]).toEqual(['body', undefined]);
  page.silent.set(false);
  await fixture.whenStable();
  expect(said()).toBe('');
});
