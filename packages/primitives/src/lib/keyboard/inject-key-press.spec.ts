import { Component, Injector, PLATFORM_ID, runInInjectionContext, signal, type Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { KeyCode } from '@wireloom/kernel';
import { withDefaults, provideWireloom } from '../config';
import { WlFlow } from '../flow';
import { WlNoKey } from '../input';
import { render } from '../testing-internal';
import { injectKeyPress, type KeyPressOptions } from './index';

type Case = readonly [name: string, keyCode: KeyCode | null, steps: string, options?: KeyPressOptions];

// Each step is a key that goes down (`+`) or comes up (`-`), named `key/code`, or something that
// happens to the window. `=1` and `=0` say whether the key code is held after it. `in:` is typed in a
// text field, `nokey:` in an area with that class.
// Upstream's `useKeyPress` (React Flow at the pin, in jsdom) gives the same answers, but for the rows from 13.1.0.
const cases: readonly Case[] = [
  // table:start
  ['a single key', 'a', '+a/KeyA =1 -a/KeyA =0'],
  ['another key', 'a', '+b/KeyB =0 -b/KeyB =0'],
  ['no key', null, '+a/KeyA =0'],
  ['a key that repeats', 'a', '+a/KeyA =1 +a/KeyA =1 -a/KeyA =0'],
  ['a key by its code', 'KeyA', '+q/KeyA =1 -q/KeyA =0 +a/KeyQ =0'],
  ['the space bar', 'Space', '+ /Space =1 - /Space =0'],
  ['a key while another one is held', 'a', '+b/KeyB =0 +a/KeyA =0 -b/KeyB =0 +a/KeyA =1'],
  ['another key while the key is held', 'a', '+a/KeyA =1 +b/KeyB =1 -b/KeyB =1 -a/KeyA =0'],
  ['a combination', 'a+d', '+a/KeyA =0 +d/KeyD =1 -a/KeyA =0 -d/KeyD =0'],
  ['a combination in another order', 'a+d', '+d/KeyD =0 +a/KeyA =1 -d/KeyD =0'],
  ['a combination with one key too many', 'a+d', '+s/KeyS =0 +a/KeyA =0 +d/KeyD =0'],
  ['a combination with the plus key', 'Shift++', '+Shift/ShiftLeft =0 ++/Equal =1 -+/Equal =0'],
  ['alternatives', ['a', 'd+s'], '+a/KeyA =1 -a/KeyA =0 +d/KeyD =0 +s/KeyS =1 -s/KeyS =0'],
  ['no alternative', [], '+a/KeyA =0'],
  ['a modifier alone', 'Meta', '+Meta/MetaLeft =1 -Meta/MetaLeft =0'],
  ['a modifier and then another key', 'Meta', '+Meta/MetaLeft =1 +r/KeyR =1 -Meta/MetaLeft =0'],
  ['one side of a modifier', 'ShiftRight', '+Shift/ShiftLeft =0 -Shift/ShiftLeft =0 +Shift/ShiftRight =1'],
  ['a modifier and a key', 'Control+z', '+Control/ControlLeft =0 +z/KeyZ =1 -z/KeyZ =0 -Control/ControlLeft =0'],
  [
    'Meta, which hides the release of a key',
    ['Meta+s', 's'],
    '+Meta/MetaLeft =0 +s/KeyS =1 -Meta/MetaLeft =0 +s/KeyS =1',
  ],
  ['Meta, after which no key is held', 'a', '+Meta/MetaLeft =0 +s/KeyS =0 -Meta/MetaLeft =0 +a/KeyA =1'],
  ['a window that loses the focus', 'a', '+a/KeyA =1 blur =0 -a/KeyA =0 +a/KeyA =1'],
  ['a context menu', 'a+d', '+a/KeyA =0 menu =0 +d/KeyD =0 +a/KeyA =1 menu =0'],
  ['a key typed in a text field', 'a', 'in:+a/KeyA =0 in:-a/KeyA =0'],
  ['a key typed in an area with the class nokey', 'a', 'nokey:+a/KeyA =0'],
  ['a chord typed in a text field', 'Control+s', 'in:+Control/ControlLeft =0 in:+s/KeyS =1 in:-s/KeyS =0'],
  ['a chord typed in an area with the class nokey', 'Control+s', 'nokey:+Control/ControlLeft =0 nokey:+s/KeyS =1'],
  [
    'a chord in a text field without the option',
    'Control+s',
    'in:+Control/ControlLeft =0 in:+s/KeyS =0',
    { actInsideInputWithModifier: false },
  ],
  ['a key released in a text field', 'a', '+a/KeyA =1 in:-a/KeyA =0'],
  // table:end
  // What React Flow 13.1.0 repaired, from its tests/playwright/e2e/keyboard.spec.ts.
  [
    'a chord again while its modifier stays down',
    'Control+z',
    '+Control/ControlLeft =0 +z/KeyZ =1 -z/KeyZ =0 +z/KeyZ =1 -Control/ControlLeft =0 -z/KeyZ =0',
  ],
  // Upstream waits for the next `Z`. Here the case of a letter does not matter beside a modifier.
  [
    'a chord again when its modifier is pressed again',
    'Shift+Z',
    '+Shift/ShiftLeft =0 +Z/KeyZ =1 -Shift/ShiftLeft =0 +z/KeyZ =0 +Shift/ShiftLeft =1 +Z/KeyZ =1 -Z/KeyZ =0',
  ],
  ['a key while another one comes up', 'Shift', '+Shift/ShiftLeft =1 +Meta/MetaLeft =1 -Meta/MetaLeft =1'],
  ['a chord while another key comes up', 'Shift+Z', '+Shift/ShiftLeft =0 +Z/KeyZ =1 +X/KeyX =1 -X/KeyX =1 -Z/KeyZ =0'],
  [
    'one of two keys while the other one comes up',
    ['Shift', 'Space'],
    '+Shift/ShiftLeft =1 + /Space =1 - /Space =1 -Shift/ShiftLeft =0',
  ],
  ['a key whose release Meta has hidden', 'Space', '+ /Space =1 +Meta/MetaLeft =1 -Meta/MetaLeft =0 - /Space =0'],
  [
    'a chord of three keys',
    'Control+Shift+z',
    '+Control/ControlLeft =0 +Shift/ShiftLeft =0 +Z/KeyZ =1 -Z/KeyZ =0 -Shift/ShiftLeft =0',
  ],
];

const flagOf: Readonly<Record<string, 'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey'>> = {
  Shift: 'shiftKey',
  Control: 'ctrlKey',
  Alt: 'altKey',
  Meta: 'metaKey',
};

/** Types like a person: the modifiers that are down are flags of every event. */
function typist(places: Readonly<Record<string, EventTarget>>) {
  const flags: Partial<Record<string, boolean>> = {};
  return (step: string): KeyboardEvent | undefined => {
    if (step === 'blur' || step === 'menu') {
      window.dispatchEvent(new Event(step === 'blur' ? 'blur' : 'contextmenu'));
      return undefined;
    }
    const [, place = '', sign, key = '', code = ''] = /^(?:(\w+):)?([+-])(.+)\/(\w+)$/.exec(step) ?? [];
    const flag = flagOf[key];
    if (flag) flags[flag] = sign === '+';
    const event = new KeyboardEvent(sign === '+' ? 'keydown' : 'keyup', {
      key,
      code,
      bubbles: true,
      composed: true,
      cancelable: true,
      ...flags,
    });
    places[place]?.dispatchEvent(event);
    return event;
  };
}

const steps = (script: string): [string, boolean][] =>
  [...script.matchAll(/(\S+(?: \/\w+)?) =([01])/g)].map(([, step = '', held]) => [step, held === '1']);

const hold = (keyCode: Parameters<typeof injectKeyPress>[0], options?: KeyPressOptions): Signal<boolean> =>
  TestBed.runInInjectionContext(() => injectKeyPress(keyCode, options));

describe('injectKeyPress', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it.each(cases.map(([name, keyCode, script, options]) => ({ name, keyCode, script, options })))(
    'follows $name: $keyCode',
    ({ keyCode, script, options }) => {
      document.body.innerHTML = '<input /><div class="nokey"><p></p></div>';
      const [field, area] = [document.querySelector('input'), document.querySelector('p')];
      if (!field || !area) throw new Error('The page is not there.');
      const type = typist({ '': document.body, in: field, nokey: area });
      const held = hold(keyCode, options);
      const expected = steps(script);
      expect(expected.length).toBeGreaterThan(0);
      const seen = expected.map(([step]) => {
        type(step);
        return [step, held()];
      });
      expect(seen).toEqual(expected);
    },
  );

  it('knows a key whose name changed while it was down', () => {
    // Upstream keeps `Z` for ever and then matches nothing any more.
    const type = typist({ '': document.body });
    const held = hold('a');
    for (const step of ['+Shift/ShiftLeft', '+Z/KeyZ', '-Shift/ShiftLeft', '-z/KeyZ', '+a/KeyA']) type(step);
    expect(held()).toBe(true);
  });

  it('takes the key from the browser, unless a button needs it', () => {
    document.body.innerHTML = '<button></button>';
    const button = document.querySelector('button');
    if (!button) throw new Error('No button.');
    const type = typist({ '': document.body, button });
    const held = hold(['Space', 'Control+ ']);
    expect(type('+x/KeyX')?.defaultPrevented).toBe(false);
    type('-x/KeyX');
    expect(type('+ /Space')?.defaultPrevented).toBe(true);
    type('- /Space');
    expect(type('button:+ /Space')?.defaultPrevented).toBe(false);
    expect(held()).toBe(true);
    type('- /Space');

    const enter = hold('Enter', { preventDefault: false });
    expect(type('+Enter/Enter')?.defaultPrevented).toBe(false);
    expect(enter()).toBe(true);
  });

  it('follows a key code that changes', () => {
    const type = typist({ '': document.body });
    const keyCode = signal<KeyCode | null>('a');
    const held = hold(keyCode);
    type('+a/KeyA');
    expect(held()).toBe(true);
    keyCode.set(null);
    expect(held()).toBe(false);
    keyCode.set(['b']);
    type('-a/KeyA');
    type('+b/KeyB');
    expect(held()).toBe(true);
    keyCode.set(['b']);
    expect(held()).toBe(true);
  });

  it.each([
    ['MacIntel; Mac OS X 10_15', '+Meta/MetaLeft'],
    ['Windows NT 10.0', '+Control/ControlLeft'],
  ])('knows Mod on %s', (userAgent, step) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    const held = hold('Mod');
    typist({ '': document.body })(step);
    expect(held()).toBe(true);
  });

  it('hears a target of its own, which may come later', () => {
    const [one, two] = [document.createElement('div'), document.createElement('div')];
    document.body.append(one, two);
    const type = typist({ '': document.body, one, two });
    const target = signal<HTMLElement | undefined>(one);
    const fixed = hold('a', { target: one });
    const moving = hold('a', { target });
    TestBed.tick();
    type('two:+a/KeyA');
    expect([fixed(), moving()]).toEqual([false, false]);
    type('one:+a/KeyA');
    expect([fixed(), moving()]).toEqual([true, true]);
    target.set(two);
    TestBed.tick();
    expect(moving()).toBe(false);
    type('two:+a/KeyA');
    expect(moving()).toBe(true);
    // Upstream listens to the document when it is given nothing.
    target.set(undefined);
    TestBed.tick();
    type('+a/KeyA');
    expect(moving()).toBe(true);
  });

  it('stops with whoever asked', () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    const injector = Injector.create({ providers: [], parent: TestBed.inject(Injector) });
    const held = runInInjectionContext(injector, () => injectKeyPress('a'));
    injector.destroy();
    expect(remove).toHaveBeenCalledTimes(2);
    typist({ '': document.body })('+a/KeyA');
    expect(held()).toBe(false);
  });

  it('listens to nothing on the server', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const add = vi.spyOn(EventTarget.prototype, 'addEventListener');
    expect(hold('Mod+a')()).toBe(false);
    expect(add).not.toHaveBeenCalled();
  });

  it('knows the areas of the flow around it that keep their keys', async () => {
    @Component({
      selector: 'app-held',
      imports: [WlNoKey],
      template: '<p wlNoKey><b id="boundary"></b></p><p class="quiet"><b id="class"></b></p><b id="free"></b>',
    })
    class Held {
      readonly held = injectKeyPress('a');
    }
    @Component({ imports: [Held, WlFlow], template: '<div wlFlow><app-held #inner /></div>' })
    class Page {}
    const { element, fixture } = await render(Page, [provideWireloom(withDefaults({ noKeyClass: 'quiet' }))]);
    const { held } = fixture.debugElement.children[0]?.children[0]?.componentInstance as Held;
    const type = typist({ boundary: element('#boundary'), quiet: element('#class'), free: element('#free') });
    type('boundary:+a/KeyA');
    type('quiet:+a/KeyA');
    expect(held()).toBe(false);
    type('free:+a/KeyA');
    expect(held()).toBe(true);
  });
});
