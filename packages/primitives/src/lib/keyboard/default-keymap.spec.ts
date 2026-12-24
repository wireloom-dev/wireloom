import {
  Component,
  Directive,
  ElementRef,
  EnvironmentInjector,
  Injector,
  PLATFORM_ID,
  createComponent,
  createEnvironmentInjector,
  inject,
  input,
  signal,
  viewChild,
  type Provider,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { KeyCode } from '@wireloom/kernel';
import { provideFlowCommand, provideFlowKeys, provideWireloom, withCommands, withKeymap } from '../config';
import { FlowClock, FlowCommands, FlowDiagnostics, FlowOptions, InputPipeline, Keymap } from '../contracts';
import { WlFlow } from '../flow';
import { WlNoKey } from '../input';
import { FlowProvider, injectFlowRuntime } from '../scope';
import { FakeClock, SampleDriver, createFlowInjector, fake, provideFake, render, targetOf } from '../testing-internal';
import { FLOW_KEY_BINDINGS, FLOW_OVERRIDES } from '../tokens';
import type { FlowCommand, FlowOptionSource, KeyBinding, KeySample } from '../types';
import { provideBuiltIn } from '../utils/extensions';
import { DefaultKeymap } from './default-keymap';

const windows = 'Windows NT 10.0';
const mac = 'Macintosh; Intel Mac OS X 10_15_7';

/** A flow without an element, and a list of the commands that ran. */
function setup(options: { bindings?: Provider[]; source?: FlowOptionSource; userAgent?: string } = {}) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(options.userAgent ?? windows);
  const ran: unknown[] = [];
  const problems: string[] = [];
  const record = (id: string): FlowCommand => ({
    id,
    execute: (given) => void ran.push(given === undefined ? id : [id, given]),
  });
  const ids = ['selection.delete', 'app.one', 'app.two', 'app.three'];
  const injector = createFlowInjector(
    ...(options.bindings ?? []),
    provideWireloom(withCommands(...ids.map(record))),
    provideFake(FlowDiagnostics, {
      report: (code, message) => void problems.push(`${code}: ${message}`),
      log: () => undefined,
    }),
    { provide: FlowClock, useClass: FakeClock },
  );
  if (options.source) injector.get(FlowOptions).connect(options.source);
  const keymap = injector.get(Keymap);
  const driver = new SampleDriver(injector.get(InputPipeline), injector.get(FlowClock));
  /** Presses the keys of a chord and lets go. Answers whether the last one was kept from the browser. */
  const press = (chord: string, sample: Partial<KeySample> = {}): boolean => {
    const keys = chord.split('+');
    const flags = { shift: 'Shift', control: 'Control', alt: 'Alt', meta: 'Meta' };
    const held = Object.fromEntries(Object.entries(flags).map(([flag, key]) => [flag, keys.includes(key)]));
    const prevented = driver.prevented.length;
    driver.hold(held);
    for (const key of keys) driver.key(key, true, sample);
    driver.hold({});
    for (const key of keys.reverse()) driver.key(key, false, sample);
    const last = chord.split('+').at(-1);
    return driver.prevented.slice(prevented).some((entry) => entry.kind === 'key' && entry.key === last);
  };
  return { injector, keymap, driver, press, ran, problems };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the bindings of commands', () => {
  it('run the command of a chord, and keep the key from the browser', () => {
    const { press, ran } = setup({ bindings: provideWireloom(withKeymap({ 'Mod+Shift+z': 'app.one', a: 'app.two' })) });
    expect(press('Control+Shift+Z')).toBe(true);
    expect(press('a')).toBe(true);
    expect(press('Control+z')).toBe(false);
    expect(press('Shift+a')).toBe(false);
    expect(ran).toEqual(['app.one', 'app.two']);
  });

  it('add up over the levels, chord by chord, the nearest first', () => {
    TestBed.configureTestingModule({
      providers: provideWireloom(withKeymap({ a: 'app.one', b: 'app.one', Backspace: 'app.one' })),
    });
    const { keymap, press, ran, problems } = setup({
      bindings: provideWireloom(withKeymap({ a: 'app.two', b: null })),
    });
    for (const key of ['a', 'b', 'Backspace']) press(key);
    expect(ran).toEqual(['app.two', 'app.one']);
    expect(problems).toEqual([]);
    const added = keymap.bindings().filter(({ command }) => !['selection.set', 'selection.move'].includes(command));
    expect(added.map(({ keyCode, command }) => [keyCode, command])).toEqual([
      ['Shift', 'selection'],
      ['Mod', 'multi-selection'],
      ['Space', 'pan'],
      ['Mod', 'zoom'],
      ['Backspace', 'app.one'],
      ['a', 'app.two'],
    ]);
  });

  it('are replaced and removed where the library has made them', () => {
    const shown: KeyBinding = { keyCode: 'x', command: 'app.one', inputFor: ({ key }) => ({ key }) };
    const library = [
      ...provideBuiltIn(FLOW_KEY_BINDINGS, () => ({ a: 'app.one', b: 'app.one', c: 'app.one' })),
      ...provideBuiltIn(FLOW_KEY_BINDINGS, () => [shown]),
    ];
    const { press, ran } = setup({ bindings: [...library, ...provideWireloom(withKeymap({ b: 'app.two', c: null }))] });
    for (const key of ['a', 'b', 'c', 'x']) press(key);
    expect(ran).toEqual(['app.one', 'app.two', ['app.one', { key: 'x' }]]);
  });

  it('of a plugin lose to the ones of the application, a route and a component, and stay where nobody rebinds', () => {
    const keys = ['a', 'b', 'c', 'd'].map((keyCode): KeyBinding => ({ keyCode, command: 'app.one' }));
    TestBed.configureTestingModule({ providers: provideWireloom(withKeymap({ a: 'app.two' })) });
    const route = createEnvironmentInjector(
      provideWireloom(withKeymap({ b: null })),
      TestBed.inject(EnvironmentInjector),
    );
    const ran: string[] = [];
    const record = (id: string) => provideFlowCommand({ id, execute: () => void ran.push(id) });

    @Directive({ selector: '[appPlugin]', providers: provideFlowKeys(keys) })
    class Plugin {
      readonly driver = new SampleDriver(inject(InputPipeline), inject(FlowClock));
    }
    @Component({
      imports: [Plugin, WlFlow],
      providers: [provideWireloom(withKeymap({ c: 'app.three' })), ...['app.one', 'app.two', 'app.three'].map(record)],
      template: '<div wlFlow appPlugin></div>',
    })
    class Page {
      readonly plugin = viewChild.required(Plugin);
    }

    const fixture = createComponent(Page, { environmentInjector: route });
    fixture.changeDetectorRef.detectChanges();
    const { driver } = fixture.instance.plugin();
    for (const key of ['a', 'b', 'c', 'd']) {
      driver.key(key);
      driver.key(key, false);
    }
    expect(ran).toEqual(['app.two', 'app.three', 'app.one']);
    fixture.destroy();
  });

  it('come and go while the flow runs, and are the nearest then', () => {
    const { keymap, press, ran, problems } = setup({ bindings: provideWireloom(withKeymap({ a: 'app.one' })) });
    const binding: KeyBinding = { keyCode: ['a', 'b'], command: 'app.two', input: { step: 1 } };
    const unbind = keymap.bind(binding);
    press('a');
    expect(problems).toEqual([]);
    keymap.bind({ keyCode: 'b', command: 'app.three' });
    expect(problems).toEqual([expect.stringMatching(/^key-conflict: "b" .*"app.three".*"app.two"/)]);
    press('b');
    unbind();
    unbind();
    press('a');
    expect(ran).toEqual([['app.two', { step: 1 }], 'app.three', 'app.one']);
  });

  it('are asked in turn when they have a condition', () => {
    const { keymap, press, ran } = setup({ bindings: provideWireloom(withKeymap({ ArrowUp: 'app.one' })) });
    keymap.bind({
      keyCode: 'ArrowUp',
      command: 'app.two',
      when: ({ target }) => target?.owner?.kind === 'node',
      inputFor: ({ modifiers }) => ({ y: modifiers.shift ? -20 : -5 }),
    });
    press('ArrowUp');
    press('ArrowUp', { target: targetOf({ kind: 'node', id: 'a' }) });
    expect(ran).toEqual(['app.one', ['app.two', { y: -5 }]]);
  });

  it('report two commands for a chord at one level, and nothing else', () => {
    const one = setup({
      bindings: provideWireloom(
        withKeymap({ 'Mod+s': 'app.one', b: 'app.one' }),
        withKeymap({ 'Control+S': 'app.two' }),
      ),
    });
    expect(one.problems).toEqual([
      expect.stringMatching(/^key-conflict: "Mod\+s" is bound to "app.two" and to "app.one"/),
    ]);
    one.press('Control+s');
    expect(one.ran).toEqual(['app.two']);
  });

  it('say nothing in production', () => {
    const { keymap, problems } = setup({ bindings: provideWireloom(withKeymap({ a: 'app.one' })) });
    keymap.bind({ keyCode: 'a', command: 'app.one' });
    vi.stubGlobal('ngDevMode', false);
    keymap.bind({ keyCode: 'a', command: 'app.two' });
    vi.unstubAllGlobals();
    expect(problems).toEqual([]);
  });

  it('report a command that does not exist', () => {
    const { press, problems } = setup({ bindings: provideWireloom(withKeymap({ a: 'app.missing' })) });
    expect(press('a')).toBe(false);
    expect(problems).toEqual([expect.stringMatching(/^unknown-command: .*app.missing/)]);
  });

  it('leave the key to the browser when the command cannot run', () => {
    const { injector, press, ran } = setup({ bindings: provideWireloom(withKeymap({ a: 'app.no' })) });
    injector.get(FlowCommands).register({ id: 'app.no', canExecute: () => false, execute: () => ran.push('no') });
    expect(press('a')).toBe(false);
    expect(ran).toEqual([]);
  });

  it('run again while the key repeats, except the deletion', () => {
    const { driver, ran } = setup({ bindings: provideWireloom(withKeymap({ ArrowUp: 'app.one' })) });
    for (const key of ['ArrowUp', 'Backspace']) {
      driver.key(key);
      driver.key(key, true, { repeat: true });
      driver.key(key, true, { repeat: true });
      driver.key(key, false);
    }
    expect(ran).toEqual(['app.one', 'app.one', 'app.one', 'selection.delete']);
    // Backspace must not go back a page once there is nothing left to delete.
    expect(driver.prevented).toHaveLength(6);
  });

  it('follow the modifiers of the event, whose release may not have been heard', () => {
    const { driver, ran } = setup({ bindings: provideWireloom(withKeymap({ a: 'app.one', 'Mod+a': 'app.two' })) });
    driver.key('Control');
    driver.key('CapsLock');
    driver.key('a');
    driver.key('a', false);
    driver.hold({ control: true });
    driver.key('a');
    expect(ran).toEqual(['app.one', 'app.two']);
  });

  it('match only when no other key is held, and forget keys with the window', () => {
    const { driver, injector, press, ran } = setup({ bindings: provideWireloom(withKeymap({ a: 'app.one' })) });
    injector.get(InputPipeline).attach(document.createElement('div'));
    driver.key('b');
    press('a');
    expect(ran).toEqual([]);
    window.dispatchEvent(new Event('blur'));
    press('a');
    driver.key('b');
    window.dispatchEvent(new Event('contextmenu'));
    press('a');
    expect(ran).toEqual(['app.one', 'app.one']);
  });

  it('work one after the other while Meta is held, which hides releases on macOS', () => {
    const { driver, ran } = setup({
      bindings: provideWireloom(withKeymap({ 'Mod+z': 'app.one', 'Mod+a': 'app.two', b: 'app.three' })),
      userAgent: mac,
    });
    driver.hold({ meta: true });
    driver.key('Meta');
    driver.key('z');
    driver.key('z');
    driver.key('a');
    driver.hold({});
    driver.key('Meta', false);
    driver.key('b');
    expect(ran).toEqual(['app.one', 'app.one', 'app.two', 'app.three']);
  });
});

describe('typing', () => {
  const typed = { inInput: true };

  it('runs no command, except a chord with a modifier when the binding allows it', () => {
    const { keymap, press, ran } = setup({
      bindings: provideWireloom(withKeymap({ a: 'app.one', 'Mod+s': 'app.two', Enter: 'app.one' })),
      source: { deleteKeyCode: signal(['Backspace', 'Mod+x']) },
    });
    keymap.bind({ keyCode: 'Mod+b', command: 'app.three', actInsideInputWithModifier: false });
    for (const chord of ['a', 'Enter', 'Backspace', 'Control+x', 'Control+Backspace', 'Control+b']) {
      expect(press(chord, typed), chord).toBe(false);
    }
    expect(ran).toEqual([]);
    press('Control+s', typed);
    expect(ran).toEqual(['app.two']);
    press('Control+x');
    press('Control+b');
    expect(ran).toEqual(['app.two', 'selection.delete', 'app.three']);
  });

  it('runs no command at all behind the boundary nokey', () => {
    const { press, ran } = setup({ bindings: provideWireloom(withKeymap({ a: 'app.one', 'Mod+s': 'app.two' })) });
    const behind = { inInput: true, target: targetOf({ kind: 'node', id: 'a' }, { boundaries: ['nokey'] }) };
    press('a', behind);
    press('Control+s', behind);
    expect(ran).toEqual([]);
  });
});

describe('the key options', () => {
  it.each([
    [windows, 'Control'],
    [mac, 'Meta'],
  ])('have the defaults of upstream on %s', (userAgent, command) => {
    const { keymap, driver, press, ran } = setup({ userAgent });
    const names = ['selection', 'multi-selection', 'pan', 'zoom'] as const;
    const active = () => names.filter((name) => keymap.isActive(name)());
    const seen = ['Shift', 'Control', 'Meta', 'Space', 'a'].map((key) => {
      driver.key(key);
      const during = active();
      driver.key(key, false);
      return [key, during];
    });
    const held = (key: string) => (key === command ? ['multi-selection', 'zoom'] : []);
    expect(seen).toEqual([
      ['Shift', ['selection']],
      ['Control', held('Control')],
      ['Meta', held('Meta')],
      ['Space', ['pan']],
      ['a', []],
    ]);
    expect(active()).toEqual([]);
    press('Backspace');
    expect(ran).toEqual(['selection.delete']);
  });

  it('take a key, a combination, alternatives and null, and may change', () => {
    const selection = signal<KeyCode | null>('s');
    const deletion = signal<KeyCode | null>(['d', 'Control+Delete']);
    const { keymap, driver, press, ran } = setup({
      source: { selectionKeyCode: selection, deleteKeyCode: deletion, panActivationKeyCode: signal(null) },
    });
    const active = keymap.isActive('selection');
    expect(keymap.isActive('selection')).toBe(active);
    driver.key('s');
    expect(active()).toBe(true);
    selection.set('Alt+x');
    expect(active()).toBe(false);
    driver.key('s', false);
    driver.key('Alt');
    driver.key('x');
    expect(active()).toBe(true);
    selection.set(null);
    expect(active()).toBe(false);
    driver.key('x', false);
    driver.key('Alt', false);
    driver.key('Space');
    expect(keymap.isActive('pan')()).toBe(false);
    driver.key('Space', false);

    for (const chord of ['d', 'Control+Delete', 'Backspace']) press(chord);
    deletion.set(null);
    press('d');
    expect(ran).toEqual(['selection.delete', 'selection.delete']);
    expect(keymap.bindings().some(({ command }) => command === 'selection.delete')).toBe(false);
  });

  it('can be bound with withKeymap() as well, by the name of the activation key', () => {
    const { keymap, driver, press, ran } = setup({
      bindings: provideWireloom(withKeymap({ s: 'selection', Shift: null, Space: 'app.one', Backspace: null })),
    });
    driver.key('Shift');
    expect(keymap.isActive('selection')()).toBe(false);
    driver.key('Shift', false);
    driver.key('s');
    expect(keymap.isActive('selection')()).toBe(true);
    driver.key('s', false);
    driver.key('Space');
    expect(keymap.isActive('pan')()).toBe(false);
    driver.key('Space', false);
    press('Backspace');
    expect(ran).toEqual(['app.one']);
  });

  it('refuse a name that is no activation key', () => {
    expect(() => setup().keymap.isActive('drag' as never)).toThrow('"drag"');
  });
});

describe('isPressed', () => {
  it('follows any key code, with one signal each, and leaves the key to the browser', () => {
    const { keymap, driver } = setup();
    const held = keymap.isPressed(['Mod+k', 'j']);
    expect(keymap.isPressed(['Mod+k', 'j'])).toBe(held);
    driver.key('j');
    expect(held()).toBe(true);
    expect(keymap.isPressed(null)()).toBe(false);
    driver.key('j', false);
    expect(held()).toBe(false);
    expect(driver.prevented).toEqual([]);
  });
});

@Component({
  selector: 'app-node',
  template: `<input /><textarea></textarea>
    <p contenteditable="true"></p>
    <button>ok</button>
    <div class="nokey"><b class="behind-class"></b></div>
    <div wlNoKey><b class="behind-directive"></b></div>`,
  imports: [WlNoKey],
})
class NodeContent {
  readonly runtime = injectFlowRuntime();
  readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
}
@Component({
  selector: 'app-flow',
  imports: [NodeContent, WlFlow],
  template: '<div wlFlow [keyScope]="scope()" tabindex="-1"><app-node /></div>',
})
class Flow {
  readonly scope = input<'document' | 'element'>('document');
  readonly content = viewChild.required(NodeContent);
}

const keydown = (target: EventTarget, init: KeyboardEventInit): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { bubbles: true, composed: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  target.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, composed: true, ...init }));
  return event;
};

describe('the keys of a page', () => {
  /** Says which flow has run the deletion. */
  const deletion = provideFlowCommand({
    id: 'selection.delete',
    execute: () => void deleted.push(inject(FlowOptions).get('id')()),
  });
  let deleted: string[] = [];
  beforeEach(() => {
    deleted = [];
  });

  async function twoFlows(scope: 'document' | 'element') {
    @Component({ imports: [Flow], template: `<app-flow [scope]="scope" /><app-flow [scope]="scope" />` })
    class Page {
      readonly scope = scope;
    }
    const page = await render(Page, [deletion]);
    const flows = page.fixture.debugElement.children.map((child) => {
      const { host, runtime } = (child.componentInstance as Flow).content();
      return { host, runtime, id: runtime.options.get('id')() };
    });
    const [one, two] = flows;
    if (!one || !two) throw new Error('Two flows are missing.');
    return { ...page, one, two };
  }

  it('reach every flow by default', async () => {
    const { one, two } = await twoFlows('document');
    const event = keydown(document.body, { key: 'Backspace', code: 'Backspace' });
    expect(deleted).toEqual([one.id, two.id]);
    expect(event.defaultPrevented).toBe(true);
  });

  it.each(['.behind-class', '.behind-directive'])('reach no flow from %s in one of them', async (selector) => {
    const { one, two } = await twoFlows('document');
    for (const { runtime } of [one, two]) runtime.keymap.bind({ keyCode: 'Control+s', command: 'selection.delete' });
    const area = one.host.querySelector(selector);
    if (!area) throw new Error('The area is missing.');
    keydown(area, { key: 'Backspace', code: 'Backspace' });
    keydown(area, { key: 's', code: 'KeyS', ctrlKey: true });
    expect(deleted).toEqual([]);
    keydown(one.host, { key: 's', code: 'KeyS', ctrlKey: true });
    expect(deleted).toEqual([one.id, two.id]);
  });

  it('reach only the flow with the focus when the scope is the element', async () => {
    const { one, two } = await twoFlows('element');
    keydown(two.host, { key: 'Backspace', code: 'Backspace' });
    expect(deleted).toEqual([two.id]);
    keydown(document.body, { key: 'Backspace', code: 'Backspace' });
    keydown(one.host, { key: 'Backspace', code: 'Backspace' });
    expect(deleted).toEqual([two.id, one.id]);
  });

  it('are forgotten when the focus leaves a flow that hears nothing else', async () => {
    const { one } = await twoFlows('element');
    const { keymap } = one.runtime;
    const flow = one.host.parentElement;
    one.host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', shiftKey: true, bubbles: true }));
    expect(keymap.isActive('selection')()).toBe(true);
    flow?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(keymap.isActive('selection')()).toBe(false);
  });

  it('need as many listeners for two flows as for one', async () => {
    const count = async (page: () => Promise<unknown>): Promise<number> => {
      const add = vi.spyOn(EventTarget.prototype, 'addEventListener');
      await page();
      const keys = add.mock.calls.filter(([type]) => type === 'keydown' || type === 'keyup').length;
      add.mockRestore();
      TestBed.resetTestingModule();
      return keys;
    };
    expect(await count(() => render(Flow, [deletion]))).toBe(2);
    expect(await count(() => twoFlows('document'))).toBe(2);
  });

  it.each(['input', 'textarea', '[contenteditable]', '.behind-class', '.behind-directive'])(
    'delete nothing when they are typed in %s inside a node',
    async (selector) => {
      const { element } = await render(Flow, [deletion]);
      const field = element(selector);
      const event = keydown(field, { key: 'Backspace', code: 'Backspace' });
      keydown(field, { key: 'Backspace', code: 'Backspace', ctrlKey: true });
      expect(event.defaultPrevented).toBe(false);
      expect(deleted).toEqual([]);
      keydown(element('button'), { key: 'Backspace', code: 'Backspace' });
      expect(deleted).toHaveLength(1);
    },
  );

  it.each([
    ['input', 1],
    ['.behind-class', 0],
    ['.behind-directive', 0],
  ])('run a chord with a modifier typed in %s %i times', async (selector, times) => {
    const run = vi.fn();
    const { element } = await render(Flow, [
      provideFlowCommand({ id: 'app.save', execute: run }),
      provideWireloom(withKeymap({ 'Mod+s': 'app.save' })),
    ]);
    keydown(element(selector), { key: 's', code: 'KeyS', ctrlKey: true });
    expect(run).toHaveBeenCalledTimes(times);
  });

  it('still press a button that has the focus', async () => {
    const run = vi.fn();
    const { element } = await render(Flow, [
      provideFlowCommand({ id: 'app.play', execute: run }),
      provideWireloom(withKeymap({ Enter: 'app.play' })),
    ]);
    expect(keydown(element('button'), { key: 'Enter' }).defaultPrevented).toBe(false);
    expect(keydown(element('app-node'), { key: 'Enter' }).defaultPrevented).toBe(true);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('are not held any more in the next flow of a provider', async () => {
    @Component({
      imports: [FlowProvider, WlFlow],
      template: `<wl-flow-provider>
        @if (first()) {
          <div wlFlow></div>
        } @else {
          <div wlFlow></div>
        }
      </wl-flow-provider>`,
    })
    class Page {
      readonly first = signal(true);
      readonly provider = viewChild.required(FlowProvider, { read: Injector });
    }
    const { component, fixture } = await render(Page);
    const active = component.provider().get(Keymap).isActive('selection');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
    expect(active()).toBe(true);
    component.first.set(false);
    await fixture.whenStable();
    expect(active()).toBe(false);
  });

  it('go to a keymap of the application', async () => {
    const own = fake(Keymap, { isActive: () => signal(false) });
    const { fixture } = await render(Flow, [
      { provide: FLOW_OVERRIDES, useValue: [{ provide: Keymap, useValue: own }] },
    ]);
    keydown(document.body, { key: 'Backspace' });
    fixture.destroy();
    expect(deleted).toEqual([]);
  });
});

describe('a plugin and an application', () => {
  it('add and rebind with providers only', async () => {
    const heard: string[] = [];
    /** What a plugin exports. */
    const plugin = provideWireloom(
      withCommands({ id: 'history.undo', execute: () => void heard.push('undo') }),
      withKeymap({ 'Mod+z': 'history.undo' }),
    );
    @Component({
      selector: 'app-editor',
      imports: [WlFlow],
      template: '<div wlFlow></div>',
      providers: provideWireloom(
        withKeymap({ u: 'history.undo', 'Mod+z': null, Backspace: null, Delete: 'selection.delete' }),
      ),
    })
    class Editor {}
    await render(Editor, [
      plugin,
      provideFlowCommand({ id: 'selection.delete', execute: () => void heard.push('delete') }),
    ]);
    for (const key of ['u', 'Backspace', 'Delete']) keydown(document.body, { key });
    keydown(document.body, { key: 'z', ctrlKey: true });
    expect(heard).toEqual(['undo', 'delete']);
  });
});

describe('flow.setInteractive', () => {
  it('writes the three options, and an input that changes wins again', () => {
    const { injector } = setup();
    const options = injector.get(FlowOptions);
    const commands = injector.get(FlowCommands);
    const values = () => [
      options.get('nodesDraggable')(),
      options.get('nodesConnectable')(),
      options.get('elementsSelectable')(),
    ];
    expect(commands.execute('flow.setInteractive', { interactive: false })).toBeUndefined();
    expect(values()).toEqual([false, false, false]);
    expect(options.interactive()).toBe(false);
    void commands.execute('flow.setInteractive', { interactive: true });
    expect(values()).toEqual([true, true, true]);
  });
});

describe('the keymap on the server', () => {
  it('attaches and schedules nothing, and its bindings can be read', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const agent = vi.spyOn(navigator, 'userAgent', 'get');
    const spies = [
      ...(['setTimeout', 'setInterval', 'queueMicrotask', 'requestAnimationFrame'] as const).map((name) =>
        vi.spyOn(globalThis, name),
      ),
      vi.spyOn(EventTarget.prototype, 'addEventListener'),
      agent,
    ];
    const keymap = createFlowInjector().get(Keymap);
    expect(keymap).toBeInstanceOf(DefaultKeymap);
    expect(keymap.bindings()).toContainEqual({
      keyCode: 'Backspace',
      command: 'selection.delete',
      actInsideInputWithModifier: false,
    });
    expect(keymap.isActive('pan')()).toBe(false);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
