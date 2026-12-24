import { defaults, type XYPosition } from '@wireloom/kernel';
import type { FlowTarget, PointerSample } from '../types';
import type { GestureArbiter } from './arbiter';
import { rightButton } from './sampler';
import { partKey } from './target';
import type { TargetEvents } from './target-events';

/** What the pointer needs from the pipeline. */
export interface SimulatedPointerHost {
  doubleClick(target: FlowTarget, event: MouseEvent): void;
  /** Whether the pan reports the menu of a press here. */
  isMenuOfPan(target: FlowTarget): boolean;
}

/**
 * A pointer without a browser, for the sample driver of tests. The events a browser makes of a press and a
 * release are made here.
 */
export class SimulatedPointer {
  private lastClick: { readonly part: string; readonly time: number; readonly client: XYPosition } | undefined;

  constructor(
    private readonly arbiter: GestureArbiter,
    private readonly events: TargetEvents,
    private readonly host: SimulatedPointerHost,
  ) {}

  dispatch(sample: PointerSample): void {
    const { pointerId, pointerType, target, event } = sample;
    switch (sample.type) {
      case 'down':
        this.arbiter.down(sample);
        return;
      case 'cancel':
        this.arbiter.lose(pointerId);
        return;
      case 'move':
        this.arbiter.move(sample);
        if (pointerType !== 'touch' && !this.arbiter.owns(pointerId)) this.events.hover(target, event);
        return;
      case 'up': {
        const press = this.arbiter.pressOf(pointerId);
        this.arbiter.up(sample);
        if (!press || this.arbiter.endedGesture || partKey(press.target.part) !== partKey(target.part)) return;
        if (press.button === rightButton) {
          if (!this.host.isMenuOfPan(target)) this.events.report('context-menu', target, event);
        } else if (press.button === 0) this.click(sample);
      }
    }
  }

  /** Two clicks near each other count as a double click by the numbers of a double tap. */
  private click({ target, event, time, client }: PointerSample): void {
    const part = partKey(target.part);
    const last = this.lastClick;
    this.events.report('click', target, event);
    const again =
      last?.part === part &&
      time - last.time <= defaults.doubleTapDelay &&
      Math.hypot(client.x - last.client.x, client.y - last.client.y) <= defaults.doubleTapDistance;
    this.lastClick = again ? undefined : { part, time, client };
    if (again) this.host.doubleClick(target, event);
  }
}
