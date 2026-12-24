import { DirectiveSources } from '../contracts';

/** Stub of WP-190: a directive in a template defines nothing yet. */
export class DefaultDirectiveSources extends DirectiveSources {
  override defineNode(): void {
    return;
  }
  override defineEdge(): void {
    return;
  }
}
