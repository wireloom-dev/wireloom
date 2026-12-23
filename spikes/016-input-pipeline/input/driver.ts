/** Synthetic samples: a gesture test needs no browser. */
import type { Arbiter } from './arbiter';
import type { Boundary, Modifiers, PartRef, PointerKind, PointerSample, Target, WheelSample } from './types';

export const NO_MODIFIERS: Modifiers = { shift: false, ctrl: false, meta: false, alt: false };

export interface TargetSpec {
  part?: PartRef;
  owner?: Target['owner'];
  boundaries?: Boundary[];
  inDragHandle?: boolean;
  editable?: boolean;
}

export function target(spec: TargetSpec = {}): Target {
  const part = spec.part ?? { kind: 'pane' };
  return {
    part,
    owner: spec.owner ?? (part.kind === 'node' ? part : null),
    boundaries: new Set(spec.boundaries ?? (part.kind === 'node' ? ['nopan'] : [])),
    inDragHandle: spec.inDragHandle ?? false,
    editable: spec.editable ?? false,
    matches: () => false,
  };
}
export const onNode = (id: string, spec: TargetSpec = {}) => target({ part: { kind: 'node', id }, ...spec });

export interface PointerInit {
  id?: number;
  type?: PointerKind;
  button?: number;
  target?: Target;
  modifiers?: Partial<Modifiers>;
}

/** Client, container and screen coordinates coincide; flow coordinates follow the viewport. */
export function createDriver(arbiter: Arbiter, viewport: () => { x: number; y: number; zoom: number }) {
  const downs = new Map<number, Required<PointerInit>>();
  const send = (type: PointerSample['type'], x: number, y: number, init: PointerInit) => {
    const id = init.id ?? 1;
    const base = type === 'down' ? undefined : downs.get(id);
    const merged: Required<PointerInit> = {
      id,
      type: init.type ?? base?.type ?? 'mouse',
      button: init.button ?? base?.button ?? 0,
      target: init.target ?? base?.target ?? target(),
      modifiers: init.modifiers ?? base?.modifiers ?? {},
    };
    if (type === 'down') downs.set(id, merged);
    const v = viewport();
    arbiter.pointer({
      type,
      pointerId: id,
      pointerType: merged.type,
      button: merged.button,
      buttons: type === 'up' ? 0 : 1,
      isPrimary: id === 1,
      modifiers: { ...NO_MODIFIERS, ...merged.modifiers },
      time: 0,
      client: { x, y },
      container: { x, y },
      flow: { x: (x - v.x) / v.zoom, y: (y - v.y) / v.zoom },
      target: merged.target,
      preventDefault: () => undefined,
    });
  };
  return {
    down: (x: number, y: number, init: PointerInit = {}) => send('down', x, y, init),
    move: (x: number, y: number, init: PointerInit = {}) => send('move', x, y, init),
    up: (x: number, y: number, init: PointerInit = {}) => send('up', x, y, init),
    cancel: (init: PointerInit = {}) => send('cancel', 0, 0, init),
    wheel: (deltaY: number, spec: Partial<WheelSample> = {}) =>
      arbiter.wheel({
        deltaX: 0,
        deltaY,
        deltaMode: 0,
        modifiers: NO_MODIFIERS,
        container: { x: 0, y: 0 },
        target: target(),
        preventDefault: () => undefined,
        ...spec,
      }),
  };
}
