import { pointToRendererPoint, type Viewport, type XYPosition } from '@wireloom/kernel';
import type { FlowTarget, KeySample, PointerSample, WheelSample } from '../types';
import { modifiersOf } from '../utils/modifiers';

export const middleButton = 1;
export const rightButton = 2;

/** What a sample needs besides the event. */
export interface SamplerContext {
  readonly root: HTMLElement;
  readonly now: () => number;
  readonly viewport: () => Viewport;
}

/** Events without a pointer type, such as synthetic ones, come from a mouse. */
export const pointerTypeOf = ({ pointerType }: PointerEvent): PointerSample['pointerType'] =>
  pointerType === 'touch' || pointerType === 'pen' ? pointerType : 'mouse';

/** Turns the events of the browser into samples. */
export class Sampler {
  private left = 0;
  private top = 0;
  private scaleX = 1;
  private scaleY = 1;

  constructor(private readonly context: SamplerContext) {}

  /**
   * Reads where the flow is. Once per press and per turn of the wheel: after a style write, reading
   * the layout costs a recalculation of every node.
   */
  measure(): void {
    const { root } = this.context;
    const rect = root.getBoundingClientRect();
    this.left = rect.left;
    this.top = rect.top;
    // A CSS scale on an ancestor changes the rectangle and not the size of the layout.
    this.scaleX = rect.width / root.offsetWidth || 1;
    this.scaleY = rect.height / root.offsetHeight || 1;
  }

  /** @param target - asked at most once, and only when a gesture reads the target */
  pointer(type: PointerSample['type'], event: PointerEvent, target: () => FlowTarget): PointerSample {
    let found: FlowTarget | undefined;
    return {
      ...this.base(event),
      kind: 'pointer',
      type,
      pointerId: event.pointerId,
      pointerType: pointerTypeOf(event),
      isPrimary: event.isPrimary,
      button: event.button,
      buttons: event.buttons,
      event,
      get target() {
        return (found ??= target());
      },
    };
  }

  wheel(event: WheelEvent, target: FlowTarget): WheelSample {
    return {
      ...this.base(event),
      kind: 'wheel',
      deltaX: event.deltaX,
      deltaY: event.deltaY,
      deltaMode: event.deltaMode,
      target,
      event,
    };
  }

  key(event: KeyboardEvent, target: FlowTarget | null, inInput: boolean): KeySample {
    return {
      kind: 'key',
      key: event.key,
      code: event.code,
      down: event.type === 'keydown',
      repeat: event.repeat,
      modifiers: modifiersOf(event),
      time: this.context.now(),
      target,
      inInput,
      event,
      preventDefault: () => {
        event.preventDefault();
      },
    };
  }

  private base(event: MouseEvent) {
    const client: XYPosition = { x: event.clientX, y: event.clientY };
    const container: XYPosition = {
      x: (client.x - this.left) / this.scaleX,
      y: (client.y - this.top) / this.scaleY,
    };
    const { x, y, zoom } = this.context.viewport();
    return {
      client,
      container,
      flow: pointToRendererPoint(container, [x, y, zoom]),
      modifiers: modifiersOf(event),
      time: this.context.now(),
      preventDefault: () => {
        event.preventDefault();
      },
    };
  }
}

/** The elements at a point from the innermost outwards, through shadow roots, as `composedPath()` lists them. */
export function pathAt(root: Element, { x, y }: Readonly<XYPosition>): readonly EventTarget[] {
  // The hit test belongs to the tree the flow is in: a document sees only the host of a shadow root.
  let tree = root.getRootNode() as Document | ShadowRoot | null;
  let hit: Element | null = null;
  while (tree) {
    const inner: Element | null = tree.elementFromPoint(x, y);
    if (!inner || inner === hit) break;
    hit = inner;
    tree = inner.shadowRoot;
  }
  const path = pathFrom(hit);
  return path.includes(root) ? path : [];
}

/** An element and what is around it, as `composedPath()` lists them. An event has that only while it is dispatched. */
export function pathFrom(target: Node | null): readonly EventTarget[] {
  const path: Node[] = [];
  let step = target;
  while (step) {
    path.push(step);
    step = (step as Element).assignedSlot ?? step.parentNode ?? (step as Partial<ShadowRoot>).host ?? null;
  }
  return path;
}
