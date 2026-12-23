import { PAN_RULES, MARQUEE_RULES, admit, type RuleInput } from '../input/rules';
import type { FlowGesture, GestureContext, PointerSample } from '../input/types';
import { NODE_HEIGHT, NODE_WIDTH } from '../flow/model';

export const ruleInput = (sample: PointerSample, { flow }: GestureContext): RuleInput => ({
  sample,
  options: flow.options(),
  selectionKey: flow.selectionKeyPressed(),
  panKey: flow.panKeyPressed(),
});

export class PanePan implements FlowGesture {
  readonly name = 'pane-pan';
  readonly priority = 10;
  readonly alongside = ['wheel'];
  readonly yieldsTo = ['pinch'];

  recognize(down: PointerSample, context: GestureContext) {
    if (!admit(PAN_RULES, ruleInput(down, context)).accept) return null;
    // No autoscroll on the middle button.
    if (down.button === 1) down.preventDefault();
    const { flow } = context;
    return {
      threshold: { distance: flow.options().paneClickDistance },
      start: () => {
        const from = flow.viewport();
        const move = (s: PointerSample) =>
          flow.setViewport({
            ...flow.viewport(),
            x: from.x + s.container.x - down.container.x,
            y: from.y + s.container.y - down.container.y,
          });
        return { move, end: () => undefined, cancel: () => undefined };
      },
      ...(down.button === 2 ? { click: () => flow.emit('pane-context-menu') } : {}),
    };
  }
}

/** A click on the bare pane. It starts a silent session on a drag, so the release is no click. */
export class PaneClick implements FlowGesture {
  readonly name = 'pane-click';
  readonly priority = 0;
  readonly alongside = '*' as const;
  readonly yieldsTo = ['pinch'];

  recognize(down: PointerSample, { flow }: GestureContext) {
    if (down.target.part.kind !== 'pane' || down.button !== 0) return null;
    const silent = () => undefined;
    return {
      threshold: { distance: flow.options().paneClickDistance },
      start: () => ({ move: silent, end: silent, cancel: silent }),
      click: () => flow.paneClick(),
    };
  }
}

export class Marquee implements FlowGesture {
  readonly name = 'marquee';
  readonly priority = 40;
  readonly alongside = [] as const;

  recognize(down: PointerSample, context: GestureContext) {
    if (!admit(MARQUEE_RULES, ruleInput(down, context)).accept) return null;
    const { flow } = context;
    return {
      threshold: { distance: flow.selectionKeyPressed() ? 0 : flow.options().paneClickDistance },
      start: () => {
        flow.selectOnly(new Set());
        flow.nodesSelectionActive.set(false);
        const move = (s: PointerSample) => {
          const v = flow.viewport();
          const x = Math.min(down.flow.x, s.flow.x);
          const y = Math.min(down.flow.y, s.flow.y);
          const right = Math.max(down.flow.x, s.flow.x);
          const bottom = Math.max(down.flow.y, s.flow.y);
          flow.marquee.set({ x: x * v.zoom + v.x, y: y * v.zoom + v.y, width: (right - x) * v.zoom, height: (bottom - y) * v.zoom });
          const inside = flow
            .nodes()
            .filter(
              (n) =>
                !n.hidden &&
                n.selectable !== false &&
                n.position.x >= x &&
                n.position.y >= y &&
                n.position.x + NODE_WIDTH <= right &&
                n.position.y + NODE_HEIGHT <= bottom,
            );
          flow.selectOnly(new Set(inside.map((n) => n.id)));
        };
        return {
          move,
          end: () => {
            flow.marquee.set(null);
            flow.nodesSelectionActive.set(flow.selectedIds().size > 0);
          },
          cancel: () => flow.marquee.set(null),
        };
      },
    };
  }
}
