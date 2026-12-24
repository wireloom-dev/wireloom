import type { FlowPart, FlowPartKind, FlowTarget, TargetEvent, TargetEventType, Unregister } from '../types';
import { nothing, partKey, partsOf, reportedParts } from './target';

type Handler = (event: TargetEvent) => void;

/**
 * Tells the features what happened to a kind of part.
 *
 * A click, a double click and a context menu are reported for the part that was hit and for the node
 * or edge around it, so the pane hears only of clicks on itself. The pointer enters and leaves parts
 * as it enters and leaves their elements: a part inside another one does not end the outer one.
 */
export class TargetEvents {
  private readonly handlers = new Map<string, Set<Handler>>();
  /** The parts under the pointer, the innermost first. */
  private hovered: ReadonlyMap<string, FlowPart> = new Map();

  on(kind: FlowPartKind, type: TargetEventType, handler: Handler): Unregister {
    const key = `${kind} ${type}`;
    const handlers = this.handlers.get(key) ?? new Set();
    this.handlers.set(key, handlers);
    // A function of its own, so the same handler can be added twice.
    const own: Handler = (event) => {
      handler(event);
    };
    handlers.add(own);
    return () => handlers.delete(own);
  }

  /** Reports a click, a double click or a context menu. */
  report(type: 'click' | 'double-click' | 'context-menu', target: FlowTarget, event: MouseEvent): void {
    for (const part of reportedParts(target)) this.tell(type, part, target, event);
  }

  /** Follows the pointer. `null`: it left the flow. */
  hover(target: FlowTarget | null, event: MouseEvent): void {
    const now = target ?? nothing;
    const before = this.hovered;
    const after = new Map(target ? partsOf(target).map((part) => [partKey(part), part]) : []);
    this.hovered = after;
    for (const [key, part] of before) if (!after.has(key)) this.tell('leave', part, now, event);
    for (const [key, part] of [...after].reverse()) if (!before.has(key)) this.tell('enter', part, now, event);
    for (const part of after.values()) this.tell('move', part, now, event);
  }

  private tell(type: TargetEventType, part: FlowPart, target: FlowTarget, event: MouseEvent): void {
    for (const handler of [...(this.handlers.get(`${part.kind} ${type}`) ?? [])])
      handler({ type, part, target, event });
  }
}
