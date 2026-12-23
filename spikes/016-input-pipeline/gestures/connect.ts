import { handlesOf, type Connection, type FlowModel, type HandleRef } from '../flow/model';
import { findHandle } from '../input/math';
import type { FlowGesture, GestureContext, PointerSample, Point } from '../input/types';
import { autoPanner } from './auto-pan';

function handleAt(down: PointerSample, flow: FlowModel): HandleRef | null {
  const part = down.target.part;
  if (part.kind !== 'handle' || down.button !== 0 || flow.node(part.nodeId)?.connectable === false) return null;
  return { nodeId: part.nodeId, handleId: part.handleId, type: part.type };
}

const valid = (flow: FlowModel, from: HandleRef, to: HandleRef) =>
  from.type !== to.type && flow.node(to.nodeId)?.connectable !== false;

function connect(flow: FlowModel, from: HandleRef, to: HandleRef): void {
  if (from.type === 'source') flow.addEdge(from.nodeId, to.nodeId);
  else flow.addEdge(to.nodeId, from.nodeId);
}

export class Connect implements FlowGesture {
  readonly name = 'connect';
  readonly priority = 50;
  readonly alongside = ['wheel'];
  /** Nothing takes a connection: a second touch does not abort it. */
  readonly yieldsTo = [] as const;

  recognize(down: PointerSample, { flow, clock }: GestureContext) {
    const from = handleAt(down, flow);
    if (!from) return null;
    return {
      threshold: { distance: flow.options().connectionDragThreshold },
      start: () => {
        const node = flow.node(from.nodeId);
        const fromPoint = (node && handlesOf(node).find((h) => h.ref.type === from.type)?.at) ?? down.flow;
        const apply = (at: Point) => {
          const pointer = flow.toFlow(at);
          const hit = findHandle(flow.nodes(), pointer, from, flow.options().connectionRadius);
          const isValid = hit ? valid(flow, from, hit.ref) : null;
          const next: Connection = {
            from,
            fromPoint,
            to: isValid && hit ? hit.at : pointer,
            toHandle: hit?.ref ?? null,
            isValid,
          };
          flow.connection.set(next);
        };
        const panner = autoPanner(flow, clock, apply);
        const stop = () => {
          panner.stop();
          flow.connection.set(null);
        };
        flow.emit('connect-start');
        return {
          move: (s: PointerSample) => {
            apply(s.container);
            if (flow.options().autoPanOnConnect) panner.move(s.container);
          },
          end: (s: PointerSample) => {
            apply(s.container);
            const last = flow.connection();
            if (last?.isValid && last.toHandle) connect(flow, from, last.toHandle);
            stop();
            flow.emit('connect-end');
          },
          cancel: stop,
        };
      },
    };
  }
}

export class ClickConnect implements FlowGesture {
  readonly name = 'click-connect';
  readonly priority = 35;
  readonly alongside = '*' as const;

  recognize(down: PointerSample, { flow }: GestureContext) {
    const to = handleAt(down, flow);
    if (!to || !flow.options().connectOnClick) return null;
    return {
      threshold: { distance: flow.options().connectionDragThreshold },
      click: () => {
        const from = flow.clickStart();
        if (!from) {
          flow.emit('click-connect-start');
          flow.clickStart.set(to);
          return;
        }
        const isValid = valid(flow, from, to);
        if (isValid) connect(flow, from, to);
        flow.emit('click-connect-end', { isValid, toHandle: to });
        flow.clickStart.set(null);
      },
    };
  }
}
