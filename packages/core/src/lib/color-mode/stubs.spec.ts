// What the stubs of WP-180 promise until it replaces them. WP-180 deletes this file.
import { runInInjectionContext, signal } from '@angular/core';
import { FlowOptions, type FlowOptionValues } from '@wireloom/primitives';
import { createFlowInjector } from '../../../../primitives/src/lib/testing-internal';
import { injectColorModeClass } from './inject-color-mode';

describe('the colour mode', () => {
  it('is a class, or none when the flow follows the page', () => {
    const mode = signal<FlowOptionValues['forceColorMode']>(undefined);
    const injector = createFlowInjector();
    injector.get(FlowOptions).connect({ forceColorMode: mode });
    const name = runInInjectionContext(injector, injectColorModeClass);
    expect(name()).toBe('');
    mode.set('dark');
    expect(name()).toBe('dark');
  });
});
