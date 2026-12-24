import { InputPipeline } from '../contracts';
import type { FlowTarget, Unregister } from '../types';
import { noop } from '../utils/noop';
import { notImplemented } from '../utils/not-implemented';

/** Stub of WP-104: listens to nothing. */
export class DefaultInputPipeline extends InputPipeline {
  override attach(): Unregister {
    return noop;
  }
  override addGesture(): Unregister {
    return noop;
  }
  override onTarget(): Unregister {
    return noop;
  }
  override onFocus(): Unregister {
    return noop;
  }
  override onKey(): Unregister {
    return noop;
  }
  override hitTest(): FlowTarget {
    return notImplemented('WP-104');
  }
  override dispatch(): void {
    notImplemented('WP-104');
  }
}
