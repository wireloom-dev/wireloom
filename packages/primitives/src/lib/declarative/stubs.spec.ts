// What the stubs of WP-190 promise until it replaces them. WP-190 deletes this file.
import { DirectiveSources } from '../contracts';
import { createFlowInjector } from '../testing-internal';

describe('stubs of the declarative mode', () => {
  it('ignores directives', () => {
    const sources = createFlowInjector().get(DirectiveSources);
    expect(() => {
      sources.defineNode({} as never);
      sources.defineEdge({} as never);
    }).not.toThrow();
  });
});
