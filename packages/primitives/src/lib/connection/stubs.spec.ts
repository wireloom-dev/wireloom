// What the stubs of WP-130 promise until it replaces them. WP-130 deletes this file.
import { Component, runInInjectionContext } from '@angular/core';
import { initialConnection } from '@wireloom/kernel';
import { ConnectionState } from '../contracts';
import { WlFlow } from '../flow';
import { createFlowInjector, expectNotImplemented, render } from '../testing-internal';
import { WlConnectionLine, injectConnection } from './index';

@Component({
  imports: [WlConnectionLine, WlFlow],
  template: `
    <svg wlFlow>
      <g wlConnectionLine #line="wlConnectionLine">{{ line.inProgress() }} {{ line.path() }}</g>
    </svg>
  `,
})
class Page {}

describe('stubs of the connection', () => {
  it('is not in progress', async () => {
    expect((await render(Page)).element('.wl-connection-line').textContent.trim()).toBe('false');
    const injector = createFlowInjector();
    const state = injector.get(ConnectionState);
    const [whole, part] = runInInjectionContext(
      injector,
      () => [injectConnection(), injectConnection((connection) => connection.inProgress)] as const,
    );
    expect(whole()).toBe(initialConnection);
    expect(part()).toBe(false);
    expect(state.clickStart()).toBeNull();
    expectNotImplemented('WP-130', [
      () => {
        state.set(initialConnection);
      },
      () => {
        state.setClickStart(null);
      },
      () => {
        state.cancel();
      },
      () => {
        state.setCancel(null);
      },
    ]);
  });
});
