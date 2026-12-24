import type { ModifierKeys, XYPosition } from '@wireloom/kernel';
import type { FlowClock, InputPipeline } from '../contracts';
import type { FlowPart, FlowTarget, InteractionBoundary, KeySample, PointerSample, WheelSample } from '../types';

const noModifiers: ModifierKeys = { shift: false, control: false, alt: false, meta: false };

/** What a sample hits, without an element. */
export function targetOf(
  part: FlowPart,
  options: {
    readonly boundaries?: readonly InteractionBoundary[];
    readonly inDragHandle?: boolean;
    readonly editable?: boolean;
  } = {},
): FlowTarget {
  const boundaries = new Set(options.boundaries);
  const nodeId =
    part.kind === 'node' || part.kind === 'drag-handle'
      ? part.id
      : part.kind === 'handle' || part.kind === 'resize-control'
        ? part.nodeId
        : undefined;
  const edgeId = part.kind === 'edge' ? part.id : part.kind === 'reconnect-anchor' ? part.edgeId : undefined;
  return {
    part,
    owner:
      nodeId !== undefined ? { kind: 'node', id: nodeId } : edgeId !== undefined ? { kind: 'edge', id: edgeId } : null,
    boundaries,
    inDragHandle: options.inDragHandle ?? part.kind === 'drag-handle',
    editable: options.editable ?? false,
    matches: () => false,
    ...(nodeId !== undefined && { nodeId }),
    ...(edgeId !== undefined && { edgeId }),
    ...(part.kind === 'handle' && { handle: { nodeId: part.nodeId, handleId: part.handleId, type: part.type } }),
    noDrag: boundaries.has('nodrag'),
    noPan: boundaries.has('nopan'),
    noWheel: boundaries.has('nowheel'),
    noKey: boundaries.has('nokey'),
  };
}

/** The pane: what a sample hits by default. */
export const paneTarget = targetOf({ kind: 'pane' });

/**
 * Feeds a pipeline with samples, as a person would with a mouse and a keyboard, without a browser.
 * The container is at the corner of the window and the viewport is not moved, so all three
 * positions of a sample are the same; pass `sample` for anything else.
 */
export class SampleDriver {
  private point: XYPosition = { x: 0, y: 0 };
  private buttons = 0;
  private modifiers = noModifiers;
  private target = paneTarget;
  /** Samples whose default was prevented. */
  readonly prevented: (PointerSample | WheelSample | KeySample)[] = [];

  constructor(
    private readonly pipeline: Pick<InputPipeline, 'dispatch'>,
    private readonly clock: Pick<FlowClock, 'now'>,
  ) {}

  /** The modifier keys held from now on. */
  hold(modifiers: Partial<ModifierKeys>): void {
    this.modifiers = { ...noModifiers, ...modifiers };
  }

  /** Presses the button at a point. */
  down(point: XYPosition, target: FlowTarget = paneTarget, sample: Partial<PointerSample> = {}): void {
    this.point = point;
    this.target = target;
    this.buttons = 1;
    this.pointer('down', sample);
  }

  /** Moves the pointer, onto another part when one is given. */
  move(point: XYPosition, target: FlowTarget = this.target, sample: Partial<PointerSample> = {}): void {
    this.point = point;
    this.target = target;
    this.pointer('move', sample);
  }

  /** Releases the button where the pointer is. */
  up(target: FlowTarget = this.target, sample: Partial<PointerSample> = {}): void {
    this.target = target;
    this.buttons = 0;
    this.pointer('up', sample);
  }

  /** The browser takes the pointer away. */
  cancel(): void {
    this.buttons = 0;
    this.pointer('cancel', {});
  }

  /** Presses, moves in steps and releases. */
  drag(from: XYPosition, to: XYPosition, target: FlowTarget = paneTarget, steps = 4): void {
    this.down(from, target);
    for (let step = 1; step <= steps; step++) {
      this.move({ x: from.x + ((to.x - from.x) * step) / steps, y: from.y + ((to.y - from.y) * step) / steps });
    }
    this.up();
  }

  /** Turns the wheel; a positive `deltaY` zooms out. */
  wheel(delta: Partial<XYPosition>, point: XYPosition = this.point, target: FlowTarget = paneTarget): void {
    const sample: WheelSample = {
      ...this.base(point, target),
      kind: 'wheel',
      deltaX: delta.x ?? 0,
      deltaY: delta.y ?? 0,
      deltaMode: 0,
      event: new WheelEvent('wheel', { deltaX: delta.x ?? 0, deltaY: delta.y ?? 0 }),
      preventDefault: () => this.prevented.push(sample),
    };
    this.pipeline.dispatch(sample);
  }

  /** Presses or releases a key. */
  key(key: string, down = true, sample: Partial<KeySample> = {}): void {
    const result: KeySample = {
      kind: 'key',
      key,
      code: key,
      down,
      repeat: false,
      modifiers: this.modifiers,
      time: this.clock.now(),
      target: null,
      inInput: false,
      event: new KeyboardEvent(down ? 'keydown' : 'keyup', { key }),
      preventDefault: () => this.prevented.push(result),
      ...sample,
    };
    this.pipeline.dispatch(result);
  }

  private pointer(type: PointerSample['type'], overrides: Partial<PointerSample>): void {
    const sample: PointerSample = {
      ...this.base(this.point, this.target),
      kind: 'pointer',
      type,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      button: type === 'move' ? -1 : 0,
      buttons: this.buttons,
      event: new MouseEvent(type),
      preventDefault: () => this.prevented.push(sample),
      ...overrides,
    };
    this.pipeline.dispatch(sample);
  }

  private base(point: XYPosition, target: FlowTarget) {
    return {
      client: point,
      container: point,
      flow: point,
      modifiers: this.modifiers,
      time: this.clock.now(),
      target,
    };
  }
}
