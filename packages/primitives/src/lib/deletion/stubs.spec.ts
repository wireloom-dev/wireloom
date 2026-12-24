// What the stubs of WP-150 promise until it replaces them. WP-150 deletes this file.
import { FlowDeletion } from '../contracts';
import { createFlowInjector, expectNotImplemented } from '../testing-internal';

describe('stubs of deletion', () => {
  it('deletes nothing yet', () => {
    const deletion = createFlowInjector().get(FlowDeletion);
    expectNotImplemented('WP-150', [() => deletion.deleteElements({ nodes: [{ id: 'a' }] })]);
  });
});
