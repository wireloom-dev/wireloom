// What the stubs of WP-107 promise until it replaces them. WP-107 deletes this file.
import { Keymap } from '../contracts';
import { createFlowInjector, expectNotImplemented } from '../testing-internal';
import { injectKeyPress } from './index';

describe('stubs of the keyboard', () => {
  it('holds no key', () => {
    const keymap = createFlowInjector().get(Keymap);
    expect(keymap.bindings()).toEqual([]);
    expect(keymap.isActive('pan')()).toBe(false);
    expect(keymap.isPressed('Space')()).toBe(false);
    keymap.bind({ keyCode: 'Mod+s', command: 'app.save' })();
    expectNotImplemented('WP-107', [() => injectKeyPress('Space')]);
  });
});
