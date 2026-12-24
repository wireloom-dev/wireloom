// What the stubs of WP-107 promise until it replaces them. WP-107 deletes this file.
import { runInInjectionContext } from '@angular/core';
import { FlowCommands } from '../../contracts';
import { createFlowInjector, expectNotImplemented } from '../../testing-internal';
import { injectFlowCommands } from './index';

describe('stubs of the commands', () => {
  it('has no commands', () => {
    const injector = createFlowInjector();
    const commands = injector.get(FlowCommands);
    expect(runInInjectionContext(injector, injectFlowCommands)).toBe(commands);
    expect(commands.list()).toEqual([]);
    expect(commands.canExecute('viewport.zoomIn')()).toBe(false);
    commands.register({ id: 'app.save', execute: () => undefined })();
    expectNotImplemented('WP-107', [() => commands.execute('viewport.zoomIn')]);
  });
});
