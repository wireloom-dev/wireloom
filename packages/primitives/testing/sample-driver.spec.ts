// The driver on a flow with every service of the library, in the order an application would use it.
import { inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  InputPipeline,
  provideFlowBehavior,
  provideWireloom,
  withKeymap,
  type KeySample,
  type PointerSample,
} from '@wireloom/primitives';
import { openHeadlessPage } from './headless-page.test-d';

/** Every pointer sample and key the flow is fed, from before the first gesture. */
function open() {
  const pointers: PointerSample[] = [];
  const keys: KeySample[] = [];
  TestBed.configureTestingModule({
    providers: [
      provideWireloom(withKeymap({ 'Mod+Shift+k': 'selection.selectAll', Space: 'selection.clear' })),
      provideFlowBehavior(() => {
        const input = inject(InputPipeline);
        const dispatch = input.dispatch.bind(input);
        input.dispatch = (sample) => {
          if (sample.kind === 'pointer') pointers.push(sample);
          if (sample.kind === 'key') keys.push(sample);
          dispatch(sample);
        };
      }),
    ],
  });
  const opened = openHeadlessPage();
  return { ...opened, driver: opened.flow.driver, pointers, keys };
}

describe('SampleDriver', () => {
  it('tells a sample where it is in the window, the container and the flow', async () => {
    const { flow, driver, pointers } = open();
    vi.spyOn(flow.element, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 0, 0));
    await flow.pan({ x: 100, y: 0 });
    pointers.length = 0;
    driver.keyDown('Alt');
    driver.move({ x: 150, y: 50 });
    driver.keyUp('Alt');
    const [sample] = pointers;
    expect(sample).toMatchObject({
      client: { x: 160, y: 70 },
      container: { x: 150, y: 50 },
      flow: { x: 50, y: 50 },
      buttons: 0,
      button: -1,
      modifiers: { shift: false, control: false, alt: true, meta: false },
    });
    expect(sample?.event).toMatchObject({ type: 'pointermove', clientX: 160, clientY: 70, altKey: true });
  });

  it('hits the element it is told, else the pane', async () => {
    const { flow, driver, pointers } = open();
    const title = flow.node('b').element.querySelector('b') ?? undefined;
    driver.click({ x: 1, y: 1 }, { on: title });
    driver.click({ x: 1, y: 1 });
    await flow.settle();
    expect(pointers.map(({ target }) => target.part.kind)).toEqual(['drag-handle', 'drag-handle', 'pane', 'pane']);
    expect(pointers.map(({ event }) => (event.target as Element).localName)).toEqual(['b', 'b', 'div', 'div']);
    driver.drag({ x: 0, y: 0 }, { x: 9, y: 9 }, { on: title, to: flow.node('a').element, steps: 2 });
    expect(pointers.slice(4).map(({ type, target }) => [type, target.nodeId])).toEqual([
      ['down', 'b'],
      ['move', 'b'],
      ['move', 'a'],
      ['up', 'a'],
    ]);
  });

  it('finds the parts inside a shadow root', () => {
    const { flow, driver, pointers } = open();
    const root = flow.node('a').element.attachShadow({ mode: 'open' });
    const inner = root.appendChild(document.createElement('button'));
    driver.click({ x: 1, y: 1 }, { on: inner });
    expect(pointers[0]?.target.nodeId).toBe('a');
  });

  it('gives up a drag that is cancelled', async () => {
    const { flow, driver, names } = open();
    driver.down({ x: 75, y: 20 }, { on: flow.node('a').element });
    driver.move({ x: 80, y: 20 });
    driver.move({ x: 175, y: 20 });
    driver.cancel();
    driver.move({ x: 275, y: 20 });
    await flow.settle();
    expect(names()).not.toContain('drag');
    expect(flow.runtime.interaction.active()).toEqual([]);
  });

  it('pinches with two fingers', async () => {
    const { flow, driver, pointers } = open();
    const one = { pointerType: 'touch', pointerId: 1 } as const;
    const two = { pointerType: 'touch', pointerId: 2 } as const;
    driver.down({ x: 300, y: 300 }, one);
    driver.down({ x: 400, y: 300 }, two);
    driver.move({ x: 500, y: 300 }, two);
    driver.up(two);
    driver.up(one);
    await flow.settle();
    expect(flow.viewport()).toEqual({ x: -300, y: -300, zoom: 2 });
    expect(pointers.map(({ isPrimary }) => isPrimary)).toEqual([true, false, false, false, true]);
  });

  it('presses key combinations by the names an application binds', async () => {
    const { flow, keys } = open();
    await flow.press('Mod+Shift+k');
    expect(flow.nodes().every((node) => node.isSelected())).toBe(true);
    expect(keys.map(({ key, code, down }) => [key, code, down])).toEqual([
      ['Control', 'ControlLeft', true],
      ['Shift', 'ShiftLeft', true],
      ['K', 'KeyK', true],
      ['K', 'KeyK', false],
      ['Shift', 'ShiftLeft', false],
      ['Control', 'ControlLeft', false],
    ]);
    await flow.press('Space');
    expect(flow.nodes().some((node) => node.isSelected())).toBe(false);
    keys.length = 0;
    await flow.press('KeyA', '7', 'ArrowUp');
    expect(keys.filter(({ down }) => down).map(({ key, code }) => [key, code])).toEqual([
      ['a', 'KeyA'],
      ['7', 'Digit7'],
      ['ArrowUp', 'ArrowUp'],
    ]);
  });

  it('gives a key to what has the focus, and repeats one that is held', () => {
    const { flow, driver, keys } = open();
    driver.press('x');
    const input = flow.node('a').element.appendChild(document.createElement('input'));
    document.body.append(flow.element);
    input.focus();
    driver.keyDown('x');
    driver.keyDown('x');
    flow.element.remove();
    expect(keys.map(({ target, inInput, repeat }) => [target?.nodeId, inInput, repeat])).toEqual([
      [undefined, false, false],
      [undefined, false, false],
      ['a', true, false],
      ['a', true, true],
    ]);
  });

  it('says so when the build is one for production, which takes no samples', () => {
    const { driver, pointers, keys } = open();
    vi.stubGlobal('ngDevMode', false);
    try {
      expect(() => {
        driver.click({ x: 1, y: 1 });
      }).toThrow('needs a development build');
      expect(() => {
        driver.wheel({ y: 1 });
      }).toThrow('needs a development build');
      expect(() => {
        driver.press('x');
      }).toThrow('needs a development build');
    } finally {
      vi.unstubAllGlobals();
    }
    expect([...pointers, ...keys]).toEqual([]);
  });
});
