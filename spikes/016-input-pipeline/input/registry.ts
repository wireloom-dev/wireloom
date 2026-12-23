import { DestroyRef, Directive, ElementRef, Injectable, effect, inject, input } from '@angular/core';
import type { Boundary, ElementRegistry, PartRef, Target } from './types';

const BOUNDARIES: readonly Boundary[] = ['nodrag', 'nopan', 'nowheel', 'nokey'];
const EDITABLE = ['INPUT', 'SELECT', 'TEXTAREA'];
type Entry = PartRef | { readonly kind: 'boundary'; readonly boundary: Boundary };

/** One per flow. Lookups walk the event path; nothing depends on the number of nodes. */
@Injectable()
export class Registry implements ElementRegistry {
  private readonly entries = new Map<Element, Entry[]>();
  /** The class names honoured as boundaries, for markup written for xyflow. */
  classNames: Record<Boundary, string> = { nodrag: 'nodrag', nopan: 'nopan', nowheel: 'nowheel', nokey: 'nokey' };

  register(element: Element, part: Entry): () => void {
    const list = this.entries.get(element) ?? [];
    list.push(part);
    this.entries.set(element, list);
    return () => {
      const at = list.indexOf(part);
      if (at >= 0) list.splice(at, 1);
      if (!list.length) this.entries.delete(element);
    };
  }

  resolve(path: readonly EventTarget[], root: Element): Target {
    let part: PartRef | null = null;
    let owner: Target['owner'] = null;
    let inDragHandle = false;
    let editable = false;
    const boundaries = new Set<Boundary>();
    const withinNode: Element[] = [];

    for (const step of path) {
      if (step === root) break;
      // `nodeType`, not `instanceof`: elements of another realm (iframe) must count.
      const element = step as Element;
      if (element.nodeType !== 1) continue;
      if (!owner) withinNode.push(element);
      editable ||= EDITABLE.includes(element.tagName) || element.hasAttribute('contenteditable');
      for (const boundary of BOUNDARIES) {
        if (element.classList.contains(this.classNames[boundary])) boundaries.add(boundary);
      }
      for (const entry of this.entries.get(element) ?? []) {
        if (entry.kind === 'boundary') boundaries.add(entry.boundary);
        else if (entry.kind === 'dragHandle') inDragHandle ||= !owner;
        else {
          part ??= entry;
          if ((entry.kind === 'node' || entry.kind === 'edge') && !owner) owner = entry;
          if (entry.kind === 'handle') {
            // A handle never starts a node drag or a pane pan.
            boundaries.add('nodrag').add('nopan');
          }
        }
      }
    }

    return {
      part: part ?? { kind: 'other' },
      owner,
      boundaries,
      inDragHandle,
      editable,
      matches: (selector) => withinNode.some((element) => element.matches(selector)),
    };
  }
}

/** Registers the host as a part: `[afPart]="{ kind: 'node', id }"`. */
@Directive({ selector: '[afPart]' })
export class AfPart {
  readonly afPart = input.required<PartRef>();
  constructor() {
    const registry = inject(Registry);
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    effect((onCleanup) => onCleanup(registry.register(element, this.afPart())));
  }
}

function registerStatic(entry: Entry): void {
  const unregister = inject(Registry).register(inject<ElementRef<Element>>(ElementRef).nativeElement, entry);
  inject(DestroyRef).onDestroy(unregister);
}

/** The boundary and drag handle directives. */
@Directive({ selector: '[afNoDrag]' })
export class AfNoDrag {
  constructor() {
    registerStatic({ kind: 'boundary', boundary: 'nodrag' });
  }
}
@Directive({ selector: '[afNoPan]' })
export class AfNoPan {
  constructor() {
    registerStatic({ kind: 'boundary', boundary: 'nopan' });
  }
}
@Directive({ selector: '[afNoWheel]' })
export class AfNoWheel {
  constructor() {
    registerStatic({ kind: 'boundary', boundary: 'nowheel' });
  }
}
@Directive({ selector: '[afNoKey]' })
export class AfNoKey {
  constructor() {
    registerStatic({ kind: 'boundary', boundary: 'nokey' });
  }
}
@Directive({ selector: '[afDragHandle]' })
export class AfDragHandle {
  constructor() {
    registerStatic({ kind: 'dragHandle' });
  }
}
