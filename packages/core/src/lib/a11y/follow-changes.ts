import { DestroyRef, ElementRef, inject, untracked } from '@angular/core';
import {
  EdgesState,
  ElementRegistry,
  FlowAnnouncer,
  FlowOptions,
  InputPipeline,
  NodesState,
  injectFlowEvent,
} from '@wireloom/primitives';

/** The node or edge with the focus, and the ones it was among. */
interface Place {
  readonly kind: 'node' | 'edge';
  readonly id: string;
  readonly among: readonly string[];
  readonly fromKeyboard: boolean;
}

/**
 * Says what was selected, connected and deleted, and gives the focus of a deleted element to the one after it. The
 * browser would give it to the page, and the user of a keyboard would begin again at the start.
 *
 * For a component directly inside the element of a flow. Nothing happens with `disableKeyboardA11y`.
 */
export function followChanges(): void {
  const host = inject<ElementRef<Element>>(ElementRef).nativeElement;
  const announcer = inject(FlowAnnouncer);
  const elements = inject(ElementRegistry);
  const ids = { node: inject(NodesState).ids, edge: inject(EdgesState).ids };
  const silent = inject(FlowOptions).get('disableKeyboardA11y');
  let focused: Place | undefined;
  /** The deletion was said, so the end of its selection is no news. */
  let deleted = false;

  const say = (text: string): void => {
    if (!untracked(silent)) announcer.announce(text);
  };
  const messages = () => untracked(announcer.messages);

  inject(DestroyRef).onDestroy(
    inject(InputPipeline).onFocus((sample) => {
      // The browser takes the focus from an element that is being removed, before the deletion is told here.
      if (!sample && focused && !untracked(ids[focused.kind]).includes(focused.id)) return;
      const owner = sample?.target.owner;
      focused = owner ? { ...owner, among: untracked(ids[owner.kind]), fromKeyboard: sample.fromKeyboard } : undefined;
    }),
  );

  injectFlowEvent('selectionChange', ({ nodes, edges }) => {
    const count = { nodes: nodes.length, edges: edges.length };
    const isEmpty = count.nodes + count.edges === 0;
    // What is selected at the start, or by the program meanwhile, is not what the user did.
    if (isEmpty ? !deleted : focused) say(messages()['selection.ariaLiveMessage'](count));
    deleted = false;
  });
  injectFlowEvent('connect', (connection) => {
    say(messages()['connect.ariaLiveMessage'](connection));
  });
  injectFlowEvent('delete', ({ nodes, edges }) => {
    say(messages()['delete.ariaLiveMessage']({ nodes: nodes.length, edges: edges.length }));
    deleted = true;
    const place = focused;
    if (!place?.fromKeyboard || untracked(silent)) return;
    const { kind, id, among } = place;
    const gone = new Set((kind === 'node' ? nodes : edges).map((element) => element.id));
    if (!gone.has(id)) return;
    const at = among.indexOf(id);
    for (const other of [...among.slice(at + 1), ...among.slice(0, at).reverse()]) {
      if (gone.has(other)) continue;
      (elements.elementOf(kind, other) as HTMLElement | SVGElement | null)?.focus();
      // One that takes no focus leaves it where it is.
      if (focused !== place) return;
    }
    const flow = host.parentElement;
    flow?.setAttribute('tabindex', '-1');
    flow?.focus({ preventScroll: true });
  });
}
