// What the stubs of WP-195 promise until it replaces them. WP-195 deletes this file.
import { runInInjectionContext } from '@angular/core';
import { createFlowInjector } from '../testing-internal';
import { injectFlowTools } from './index';

describe('stubs of the tools', () => {
  it('offers nothing to an agent and answers every call', async () => {
    const tools = runInInjectionContext(createFlowInjector(), injectFlowTools);
    expect(tools.tools()).toEqual([]);
    expect(await tools.call('graph_describe', {})).toMatchObject({ ok: false, error: { code: 'unknown-tool' } });
  });
});
