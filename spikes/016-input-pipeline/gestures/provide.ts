import { Injectable, InjectionToken, inject, type Provider, type Type } from '@angular/core';
import type { FlowGesture } from '../input/types';
import { ClickConnect, Connect } from './connect';
import { NodeDrag, SelectionDrag } from './node';
import { Marquee, PaneClick, PanePan } from './pane';
import { Pinch, Wheel } from './viewport';

export const FLOW_GESTURES = new InjectionToken<readonly FlowGesture[]>('afFlowGestures');

const BUILT_IN: readonly Type<FlowGesture>[] = [
  PanePan,
  PaneClick,
  Marquee,
  NodeDrag,
  SelectionDrag,
  Connect,
  ClickConnect,
  Pinch,
  Wheel,
];
export const BUILT_IN_GESTURES = new InjectionToken<readonly FlowGesture[]>('afBuiltInGestures');
/** The flow provides these itself; a gesture added with `provideFlowGesture` of the same name wins. */
export const provideBuiltInGestures = (): Provider[] =>
  BUILT_IN.map((useClass) => ({ provide: BUILT_IN_GESTURES, useClass, multi: true }));
/** For tests without an injector. */
export const builtInGestures = (): FlowGesture[] => BUILT_IN.map((G) => new G());

/** The gestures of every level, outermost first: multi providers do not merge across injectors. */
@Injectable()
export class GestureSet {
  private readonly parent = inject(GestureSet, { optional: true, skipSelf: true });
  private readonly own = inject(FLOW_GESTURES, { optional: true, self: true }) ?? [];
  all(): FlowGesture[] {
    return [...(this.parent?.all() ?? []), ...this.own];
  }
}

/** Adds a gesture, or replaces the one with the same name. */
export function provideFlowGesture(gesture: Type<FlowGesture>): Provider[] {
  return [GestureSet, { provide: FLOW_GESTURES, useClass: gesture, multi: true }];
}
