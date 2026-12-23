import type { FlowModel } from '../flow/model';
import { NODE_DRAG_RULES, admit } from '../input/rules';
import type { FlowGesture, GestureContext, GestureSession, PointerSample, Point } from '../input/types';
import { autoPanner } from './auto-pan';
import { ruleInput } from './pane';

function dragSession(down: PointerSample, { flow, clock }: GestureContext, ids: ReadonlySet<string>): GestureSession {
  const from = new Map(
    flow.nodes().filter((n) => ids.has(n.id) && n.draggable !== false).map((n) => [n.id, n.position]),
  );
  const moving = new Set(from.keys());
  const apply = (at: Point) => {
    // Upstream aborts when a dragged node is deleted.
    if (flow.nodes().filter((n) => moving.has(n.id)).length !== moving.size) return panner.stop();
    const to = flow.toFlow(at);
    flow.update(moving, (n) => {
      const start = from.get(n.id) as Point;
      return { position: { x: start.x + to.x - down.flow.x, y: start.y + to.y - down.flow.y } };
    });
  };
  const panner = autoPanner(flow, clock, apply);
  const move = (s: PointerSample) => {
    apply(s.container);
    if (flow.options().autoPanOnNodeDrag) panner.move(s.container);
  };
  return { move, end: () => panner.stop(), cancel: () => panner.stop() };
}

const dragIds = (flow: FlowModel, id: string) => (flow.node(id)?.selected ? flow.selectedIds() : new Set([id]));

/** Drags a node, and selects it on a click. */
export class NodeDrag implements FlowGesture {
  readonly name = 'node-drag';
  readonly priority = 30;
  readonly alongside = ['wheel'];
  readonly yieldsTo = ['pinch'];

  recognize(down: PointerSample, context: GestureContext) {
    const { flow } = context;
    const { owner, part } = down.target;
    if (owner?.kind !== 'node' || part.kind === 'selection' || down.button !== 0) return null;
    const node = flow.node(owner.id);
    if (!node) return null;
    const handled =
      !node.dragHandle || (node.dragHandle === true ? down.target.inDragHandle : down.target.matches(node.dragHandle));
    const draggable = node.draggable !== false && handled && admit(NODE_DRAG_RULES, ruleInput(down, context)).accept;
    return {
      threshold: { distance: draggable ? flow.options().nodeDragThreshold : flow.options().paneClickDistance },
      click: () => flow.selectNode(node.id),
      ...(draggable
        ? {
            start: () => {
              if (!flow.node(node.id)?.selected) flow.selectNode(node.id);
              return dragSession(down, context, dragIds(flow, node.id));
            },
          }
        : {}),
    };
  }
}

/** Drags the box around a marquee selection. */
export class SelectionDrag implements FlowGesture {
  readonly name = 'selection-drag';
  readonly priority = 30;
  readonly alongside = ['wheel'];
  readonly yieldsTo = ['pinch'];

  recognize(down: PointerSample, context: GestureContext) {
    if (down.target.part.kind !== 'selection' || !admit(NODE_DRAG_RULES, ruleInput(down, context)).accept) return null;
    return {
      threshold: { distance: context.flow.options().nodeDragThreshold },
      start: () => dragSession(down, context, context.flow.selectedIds()),
    };
  }
}
