import { FlowDeletion } from '../contracts';
import type { DeletedElements } from '../types';
import { notImplemented } from '../utils/not-implemented';

/** Stub of WP-150. */
export class DefaultFlowDeletion extends FlowDeletion {
  override deleteElements(): Promise<DeletedElements> {
    return notImplemented('WP-150');
  }
}
