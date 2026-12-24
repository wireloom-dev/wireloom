import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, injectFlow, provideFlow, provideWireloom, withKeymap } from '@wireloom/core';
import { injectFlowTools, withAgentTools } from '@wireloom/primitives/agent-tools';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { OnFlow, OnProvider, Page, open } from './history-page.test-d';
import { WlHistory, injectHistory } from './public-api';

const x = (flow: FlowHarness, id = 'a') => flow.node(id).position().x;

describe('the keys', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('are the ones of macOS there', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Macintosh; Intel Mac OS X 10_15_7');
    const { flow } = await open(OnFlow);
    await flow.node('a').drag({ x: 40, y: 0 });
    await flow.press('Meta+z');
    expect(x(flow)).toBe(0);
    await flow.press('Meta+Shift+z');
    expect(x(flow)).toBe(40);
    // The list of visited pages, in a browser on macOS.
    await flow.press('Meta+z', 'Meta+y');
    expect(x(flow)).toBe(0);
  });

  it.each([OnFlow, OnProvider])('can be bound anew with withKeymap(), from the root', async (type) => {
    const { flow } = await open(type, [
      provideWireloom(withKeymap({ 'Mod+z': null, 'Mod+u': 'history.undo', 'Mod+y': 'selection.selectAll' })),
    ]);
    await flow.node('a').drag({ x: 40, y: 0 });
    await flow.press('Control+z');
    expect(x(flow)).toBe(40);
    await flow.press('Control+u');
    expect(x(flow)).toBe(0);
    await flow.press('Control+y');
    expect(x(flow)).toBe(0);
    expect(flow.runtime.nodes.selectedIds()).toHaveLength(5);
    await flow.press('Control+Shift+z');
    expect(x(flow)).toBe(40);
  });

  it('are left to the browser in a text field, and where there is nothing to undo', async () => {
    const { flow } = await open(OnFlow);
    const press = (target: Element) => {
      const event = new KeyboardEvent('keydown', {
        key: 'z',
        code: 'KeyZ',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(event);
      target.dispatchEvent(new KeyboardEvent('keyup', { key: 'z', code: 'KeyZ', bubbles: true }));
      return event.defaultPrevented;
    };
    const node = flow.node('a').element;
    document.body.append(flow.element);
    expect(press(node)).toBe(false);
    await flow.node('a').drag({ x: 40, y: 0 });
    const field = document.createElement('input');
    node.append(field);
    expect(press(field)).toBe(false);
    expect(x(flow)).toBe(40);
    expect(press(node)).toBe(true);
    expect(x(flow)).toBe(0);
    flow.element.remove();
  });
});

@Component({
  imports: [WlHistory, Wireloom],
  template: `
    <wire-loom id="one" wlHistory keyScope="element" [(nodes)]="nodes" [(edges)]="edges" />
    <wire-loom id="two" wlHistory keyScope="element" [defaultNodes]="nodes()" [(edges)]="edges" />
  `,
})
class TwoFlows extends Page {}

it('two flows on one page have a history each', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(TwoFlows);
  const one = FlowHarness.find(fixture, 'one');
  const two = FlowHarness.find(fixture, 'two');
  await one.settle();
  await one.node('a').drag({ x: 40, y: 0 });
  await two.node('a').drag({ x: 50, y: 0 });
  await two.node('b').drag({ x: 50, y: 0 });
  await one.press('Control+z');
  expect([x(one), x(two), x(two, 'b')]).toEqual([0, 50, 650]);
  expect(one.runtime.commands.canExecute('history.undo')()).toBe(false);
  await two.press('Control+z');
  await two.press('Control+z');
  expect([x(one), x(two), x(two, 'b')]).toEqual([0, 0, 600]);
  await one.press('Control+y');
  expect([x(one), x(two), x(two, 'b')]).toEqual([40, 0, 600]);
});

@Component({
  imports: [WlHistory, Wireloom],
  providers: [provideFlow()],
  template: `@if (on) {
      <wire-loom wlHistory #history="wlHistory" [(nodes)]="nodes" [(edges)]="edges" />
      <button type="button" [disabled]="!history.canUndo()">Undo</button>
    } @else {
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" />
    }`,
})
class Editor extends Page {
  on = true;
  readonly flow = injectFlow();
  readonly history = injectHistory();
}

describe('injectHistory()', () => {
  it('works in the component that has the flow in its template', async () => {
    const { page, flow, root } = await open(Editor);
    const { history } = page;
    expect([history.canUndo(), history.undo(), history.redo()]).toEqual([false, false, false]);
    page.flow.updateNodeData('a', { label: 'new' });
    await flow.settle();
    expect(history.canUndo()).toBe(true);
    expect(root.querySelector('button')?.disabled).toBe(false);
    expect(history.undo()).toBe(true);
    expect(history.canRedo()).toBe(true);
    expect(page.nodes()[0]?.data).toEqual({ label: 'A' });
    history.clear();
    expect(history.canRedo()).toBe(false);
  });

  it('has nothing to undo while the flow has no wlHistory', () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Editor);
    const { history } = fixture.componentInstance;
    fixture.componentInstance.on = false;
    fixture.detectChanges();
    fixture.componentInstance.flow.updateNodeData('a', { label: 'new' });
    history.clear();
    expect([history.canUndo(), history.canRedo(), history.undo(), history.redo()]).toEqual(Array(4).fill(false));
  });

  it('needs a flow', () => {
    TestBed.configureTestingModule({});
    expect(() => TestBed.runInInjectionContext(() => injectHistory())).toThrow();
  });
});

describe('an agent', () => {
  let tools: ReturnType<typeof injectFlowTools> | undefined;
  @Component({ selector: 'app-agent', template: '' })
  class Agent {
    constructor() {
      tools = injectFlowTools();
    }
  }
  @Component({
    imports: [Agent, WlHistory, Wireloom],
    template: `<wire-loom wlHistory [(nodes)]="nodes" [(edges)]="edges"><app-agent /></wire-loom>`,
  })
  class WithAgent extends Page {}

  it('makes steps the user can take back, and takes back steps itself', async () => {
    const { flow, undo, steps, canUndo } = await open(WithAgent, [provideWireloom(withAgentTools())]);
    const call = async (name: string, input: unknown = {}) => {
      const result = await tools?.call(name, input);
      await flow.settle();
      return result;
    };
    const names = () => tools?.tools().map(({ command }) => command);
    expect(names()).not.toContain('history.undo');
    const moved = await call('graph_moveNodes', { nodes: [{ id: 'a', x: 77, y: 0 }] });
    expect(moved).toMatchObject({ ok: true });
    expect(names()).toContain('history.undo');
    await undo();
    expect(x(flow)).toBe(0);

    await flow.node('b').drag({ x: 50, y: 0 });
    steps.length = 0;
    expect(await call('history_undo')).toEqual({ ok: true, result: true });
    expect(x(flow, 'b')).toBe(600);
    expect(await call('history_redo')).toEqual({ ok: true, result: true });
    expect(x(flow, 'b')).toBe(650);
    expect(steps.map(({ meta }) => meta.origin)).toEqual(['history', 'history']);
    await undo();
    expect(canUndo()).toBe(false);
  });
});
