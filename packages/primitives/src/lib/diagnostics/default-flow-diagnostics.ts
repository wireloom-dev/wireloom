import { FlowDiagnostics } from '../contracts';
import { notImplemented } from '../utils/not-implemented';

/** Stub of WP-100. */
export class DefaultFlowDiagnostics extends FlowDiagnostics {
  override report(): void {
    notImplemented('WP-100');
  }
  override log(): void {
    notImplemented('WP-100');
  }
}
