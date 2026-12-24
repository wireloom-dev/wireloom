import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject, untracked } from '@angular/core';
import { ElementRegistry, FlowOptions } from '../contracts';
import type { FlowPart, InteractionBoundary, Unregister } from '../types';
import { noop } from '../utils/noop';
import { createTarget, impliedBoundaries, type ResolvedTarget } from './target';

/** Hears that a part has lost its element. Ask for the part only when it matters: most removals do not. */
export type RemovedHandler = (element: Element, part: () => FlowPart) => void;

interface Boundary {
  readonly kind: InteractionBoundary;
  readonly enabled: () => boolean;
}

const boundaryClasses = {
  nodrag: 'noDragClass',
  nopan: 'noPanClass',
  nowheel: 'noWheelClass',
  nokey: 'noKeyClass',
} as const;
const boundaryKinds = Object.keys(boundaryClasses) as InteractionBoundary[];
const textTags = new Set(['INPUT', 'SELECT', 'TEXTAREA']);

// `nodeType` and not `instanceof`: an element of another realm, such as an iframe, counts too.
const isElement = (step: EventTarget): step is Element => (step as Partial<Node>).nodeType === 1;

/** Whether an element takes text, by the rule of upstream's `isInputDOMNode`. */
function takesText(element: Element): boolean {
  if (textTags.has(element.tagName)) return true;
  const editable = element.getAttribute('contenteditable');
  return editable !== null && editable !== 'false';
}

/**
 * Whether a key press belongs to a text field or to an area that keeps its keys. It looks beyond
 * the flow, because keys are heard from the whole document.
 *
 * @param path - the composed path of the key event
 * @param noKeyClass - the option of this name
 */
export function isTyping(path: readonly EventTarget[], noKeyClass: string): boolean {
  const elements = path.filter(isElement);
  return (
    (elements[0] !== undefined && takesText(elements[0])) ||
    elements.some((element) => element.classList.contains(noKeyClass))
  );
}

/** Whether the focus of an element is shown, which browsers do when it came from the keyboard. */
export function hasVisibleFocus(element: Element): boolean {
  return element.matches(':focus-visible');
}

/**
 * The parts of a flow by element. This file is the only one that reads classes, attributes and
 * selectors (tools/lint/config.mjs): the boundary classes of xyflow, editable elements, the
 * selector `dragHandle` of a node and `:focus-visible`.
 */
export class DefaultElementRegistry extends ElementRegistry {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly options = inject(FlowOptions);
  private readonly parts = new Map<Element, () => FlowPart>();
  private readonly boundaries = new Map<Element, readonly Boundary[]>();
  /** The elements of nodes and edges. Filled when it is asked, because an id is not known yet when a directive registers. */
  private readonly index = new Map<string, Element>();
  private readonly panes = new Set<Element>();
  private readonly unindexed = new Set<Element>();
  private readonly removedHandlers = new Set<RemovedHandler>();

  override register(element: Element, part: FlowPart | (() => FlowPart)): Unregister {
    if (!this.browser) return noop;
    // A function of its own, so a registration only ends itself.
    const read = (): FlowPart => (typeof part === 'function' ? part() : part);
    this.parts.set(element, read);
    this.unindexed.add(element);
    return () => {
      if (this.parts.get(element) !== read) return;
      this.parts.delete(element);
      this.unindexed.delete(element);
      this.panes.delete(element);
      for (const handler of this.removedHandlers) handler(element, () => untracked(read));
    };
  }

  override registerBoundary(
    element: Element,
    boundary: InteractionBoundary,
    enabled: () => boolean = () => true,
  ): Unregister {
    if (!this.browser) return noop;
    const entry: Boundary = { kind: boundary, enabled };
    this.boundaries.set(element, [...(this.boundaries.get(element) ?? []), entry]);
    return () => {
      const left = (this.boundaries.get(element) ?? []).filter((other) => other !== entry);
      if (left.length > 0) this.boundaries.set(element, left);
      else this.boundaries.delete(element);
    };
  }

  /** Hears when a part loses its element. For the pipeline, which cancels the gesture on it. */
  onRemoved(handler: RemovedHandler): Unregister {
    this.removedHandlers.add(handler);
    return () => this.removedHandlers.delete(handler);
  }

  /** Whether the flow has a pane. Without one, its root element takes the place. */
  hasPane(): boolean {
    this.indexNew();
    return this.panes.size > 0;
  }

  override resolve(path: readonly EventTarget[], root: Element): ResolvedTarget {
    return untracked(() => this.walk(path, root));
  }

  override elementOf(kind: 'node' | 'edge', id: string): Element | null {
    return untracked(() => {
      this.indexNew();
      const key = `${kind} ${id}`;
      const known = this.index.get(key);
      if (known && this.isPart(known, kind, id)) return known;
      // The id of an element has changed, or the element is gone.
      this.index.clear();
      this.fillIndex(this.parts.keys());
      return this.index.get(key) ?? null;
    });
  }

  private walk(path: readonly EventTarget[], root: Element): ResolvedTarget {
    const parts: FlowPart[] = [];
    const boundaries = new Set<InteractionBoundary>();
    /** The elements up to the node or edge, that one included. */
    const inside: Element[] = [];
    let enclosed = false;
    let inDragHandle = false;
    let editable = false;
    const classes = boundaryKinds.map((kind) => [kind, this.options.get(boundaryClasses[kind])()] as const);

    for (const element of path) {
      if (element === root) break;
      if (!isElement(element)) continue;
      if (!enclosed) inside.push(element);
      editable ||= takesText(element);
      for (const [kind, name] of classes) if (element.classList.contains(name)) boundaries.add(kind);
      for (const { kind, enabled } of this.boundaries.get(element) ?? []) if (enabled()) boundaries.add(kind);
      const part = this.parts.get(element)?.();
      if (!part) continue;
      parts.push(part);
      for (const kind of impliedBoundaries[part.kind] ?? []) boundaries.add(kind);
      if (part.kind === 'drag-handle') inDragHandle ||= !enclosed;
      enclosed ||= part.kind === 'node' || part.kind === 'edge';
    }
    return createTarget({
      parts,
      boundaries,
      inDragHandle,
      editable,
      matches: (selector) => inside.some((element) => element.matches(selector)),
    });
  }

  private isPart(element: Element, kind: 'node' | 'edge', id: string): boolean {
    const part = this.parts.get(element)?.();
    return part?.kind === kind && part.id === id;
  }

  private indexNew(): void {
    if (this.unindexed.size === 0) return;
    untracked(() => {
      this.fillIndex(this.unindexed);
    });
    this.unindexed.clear();
  }

  private fillIndex(elements: Iterable<Element>): void {
    for (const element of elements) {
      const part = this.parts.get(element)?.();
      if (part?.kind === 'pane') this.panes.add(element);
      if (part?.kind === 'node' || part?.kind === 'edge') this.index.set(`${part.kind} ${part.id}`, element);
    }
  }
}
