import { parseKeyCode, pointToRendererPoint, type KeyCode, type ModifierKeys, type XYPosition } from '@wireloom/kernel';
import type { FlowRuntime, FlowTarget, KeySample, PointerSample, WheelSample } from '@wireloom/primitives';

/** Set by Angular: `false` in a production build. */
declare const ngDevMode: unknown;

/**
 * What is special about a pointer sample.
 *
 * @example
 * ```ts
 * driver.click({ x: 80, y: 20 }, { on: flow.node('a').element, button: 2 });
 * ```
 */
export interface PointerOptions {
  /** The element under the pointer. The pane by default; after a press, what was under the pointer before. */
  readonly on?: Element | undefined;
  /**
   * The mouse button: 0 is the left, 1 the middle and 2 the right one. It counts for a press.
   *
   * @default 0
   */
  readonly button?: number | undefined;
  /**
   * What points.
   *
   * @default `'mouse'`
   */
  readonly pointerType?: PointerSample['pointerType'] | undefined;
  /**
   * Which pointer it is, for several fingers.
   *
   * @default 1
   */
  readonly pointerId?: number | undefined;
}

/**
 * What is special about a drag.
 *
 * @example
 * ```ts
 * driver.drag({ x: 0, y: 0 }, { x: 90, y: 0 }, { on: source.element, to: target.element, steps: 1 });
 * ```
 */
export interface DragOptions extends PointerOptions {
  /** The element under the pointer at the end, for example the handle a connection ends on. */
  readonly to?: Element | undefined;
  /**
   * In how many moves the pointer gets there.
   *
   * @default 4
   */
  readonly steps?: number | undefined;
}

const modifierOf: Readonly<Partial<Record<string, keyof ModifierKeys>>> = {
  Shift: 'shift',
  Control: 'control',
  Alt: 'alt',
  Meta: 'meta',
};
/** `buttons` of a mouse event, by `button`. */
const heldButtons: readonly number[] = [1, 4, 2];
const nativeNames = { down: 'pointerdown', move: 'pointermove', up: 'pointerup', cancel: 'pointercancel' } as const;

/** Both names a key event gives a key, from either of them. */
function keyNames(name: string, shift: boolean): { readonly key: string; readonly code: string } {
  if (name === 'Space' || name === ' ') return { key: ' ', code: 'Space' };
  if (name in modifierOf) return { key: name, code: `${name}Left` };
  const letter = /^(?:Key)?([a-z])$/i.exec(name)?.[1];
  if (letter) {
    const isCode = name.length > 1;
    const key = shift ? letter.toUpperCase() : isCode ? letter.toLowerCase() : letter;
    return { key, code: `Key${letter.toUpperCase()}` };
  }
  const digit = /^(?:Digit)?(\d)$/.exec(name)?.[1];
  return digit ? { key: digit, code: `Digit${digit}` } : { key: name, code: name };
}

/** The elements around an element from the inside out, as an event would list them. */
function pathOf(element: Element): Element[] {
  const path: Element[] = [];
  let step: Element | null = element;
  while (step) {
    path.push(step);
    const root = step.getRootNode();
    step = step.assignedSlot ?? step.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
  return path;
}

/**
 * Feeds the input pipeline of a flow with samples, as a person would with a mouse, a wheel and a keyboard. It
 * needs no layout and waits for nothing, so a test runs the same under jsdom and in a browser.
 *
 * Points are pixels of the container, from its top left corner. What is under the pointer is an element the
 * test names, and the flow finds out what part of it that is, as it does for a real event. No event of the
 * browser is dispatched: a listener an application has on a button in a node hears nothing.
 *
 * It needs a development build, as tests have. In a production build it throws.
 *
 * The views follow with the next render: `await fixture.whenStable()`. The methods of {@link FlowHarness} and
 * of the other harnesses see to that themselves.
 *
 * @example
 * ```ts
 * const { driver } = FlowHarness.find(fixture);
 * driver.pan({ x: 50, y: 0 });
 * driver.zoom(2);
 * driver.press('Mod+a', 'Delete');
 * ```
 */
export class SampleDriver {
  private point: XYPosition = { x: 0, y: 0 };
  private over: Element | undefined;
  private button = 0;
  /** The pointers that are down, with what `buttons` says of them. */
  private readonly pressed = new Map<number, number>();
  private readonly keys = new Set<string>();
  private pane: Element | undefined;

  /**
   * @param runtime - the services of the flow, from `injectFlowRuntime()`
   * @param element - the element of the flow
   */
  constructor(
    private readonly runtime: FlowRuntime,
    private readonly element: HTMLElement,
  ) {}

  /**
   * Presses a button.
   *
   * @param point - where, in pixels of the container
   * @param options - what is there, and which button
   */
  down(point: XYPosition, options: PointerOptions = {}): void {
    this.over = options.on;
    this.button = options.button ?? 0;
    this.pressed.set(options.pointerId ?? 1, heldButtons[this.button] ?? 1);
    this.point = point;
    this.pointer('down', options);
  }

  /**
   * Moves the pointer.
   *
   * @param point - where to, in pixels of the container
   * @param options - what is there
   */
  move(point: XYPosition, options: PointerOptions = {}): void {
    if ('on' in options) this.over = options.on;
    // Nothing is held, so the pointer has left what it was over.
    else if (this.pressed.size === 0) this.over = undefined;
    this.point = point;
    this.pointer('move', options);
  }

  /**
   * Releases the button where the pointer is.
   *
   * @param options - what is there
   */
  up(options: PointerOptions = {}): void {
    if ('on' in options) this.over = options.on;
    this.pressed.delete(options.pointerId ?? 1);
    this.pointer('up', options);
  }

  /**
   * Has the browser take the pointer away, which ends a gesture without a result.
   *
   * @param options - which pointer
   */
  cancel(options: PointerOptions = {}): void {
    this.pressed.delete(options.pointerId ?? 1);
    this.pointer('cancel', options);
  }

  /**
   * Presses and releases a button.
   *
   * @param point - where, in pixels of the container
   * @param options - what is there, and which button
   */
  click(point: XYPosition, options: PointerOptions = {}): void {
    this.down(point, options);
    this.up(options);
  }

  /**
   * Clicks twice.
   *
   * @param point - where, in pixels of the container
   * @param options - what is there
   */
  doubleClick(point: XYPosition, options: PointerOptions = {}): void {
    this.click(point, options);
    this.click(point, options);
  }

  /**
   * Presses, moves in steps and releases. As with a real pointer, a node starts to follow once the pointer has
   * passed the threshold; `NodeHarness.drag()` makes up for that.
   *
   * @param from - where the button goes down, in pixels of the container
   * @param to - where it comes up
   * @param options - what is there
   */
  drag(from: XYPosition, to: XYPosition, options: DragOptions = {}): void {
    const { steps = 4, to: end, on, ...pointer } = options;
    this.down(from, { ...pointer, on });
    for (let step = 1; step <= steps; step++) {
      const point = { x: from.x + ((to.x - from.x) * step) / steps, y: from.y + ((to.y - from.y) * step) / steps };
      this.move(point, step === steps && end ? { ...pointer, on: end } : pointer);
    }
    this.up(pointer);
  }

  /**
   * Drags the pane, with a button the flow pans with.
   *
   * @param delta - how far, in pixels of the screen
   */
  pan(delta: XYPosition): void {
    const { options } = this.runtime;
    const buttons = options.get('panOnDrag')();
    const from = this.centre();
    this.drag(from, { x: from.x + delta.x, y: from.y + delta.y }, { button: buttons === true ? 0 : listed(buttons) });
  }

  /**
   * Turns the wheel so far that the zoom is multiplied.
   *
   * @param factor - above 1 to zoom in
   * @param at - the point that stays where it is, in pixels of the container; its centre by default
   */
  zoom(factor: number, at?: XYPosition): void {
    // A wheel multiplies the zoom by 2 to the power of -0.002 for each pixel.
    this.wheel({ x: 0, y: -Math.log2(factor) / 0.002 }, at ?? this.centre());
  }

  /**
   * Draws a selection rectangle, with the selection key when the flow needs one.
   *
   * @param from - one corner, in pixels of the container
   * @param to - the opposite corner
   */
  marquee(from: XYPosition, to: XYPosition): void {
    const { options, keymap } = this.runtime;
    const key = options.get('selectionKeyCode')();
    const isFree = options.get('selectionOnDrag')() && options.get('panOnDrag')() !== true;
    const held = isFree || key === null || keymap.isActive('selection')() ? [] : this.keysOf(key);
    for (const name of held) this.keyDown(name);
    this.drag(from, to);
    for (const name of [...held].reverse()) this.keyUp(name);
  }

  /**
   * Turns the wheel once.
   *
   * @param delta - `deltaX` and `deltaY` in pixels; a positive `y` zooms out
   * @param at - where the pointer is, in pixels of the container; where it was by default
   * @param options - what is there
   */
  wheel(delta: Partial<XYPosition>, at: XYPosition = this.point, options: Pick<PointerOptions, 'on'> = {}): void {
    this.point = at;
    this.over = options.on;
    const { x: deltaX = 0, y: deltaY = 0 } = delta;
    const base = this.base();
    const event = new WheelEvent('wheel', { ...this.eventInit(base.client), deltaX, deltaY });
    const sample: WheelSample = { ...base, kind: 'wheel', deltaX, deltaY, deltaMode: 0, ...this.nativeOf(event) };
    this.send(sample);
  }

  /**
   * Presses key combinations, one after the other, and releases each.
   *
   * @param chords - as in `withKeymap()`: `'Delete'`, `'Mod+Shift+z'`
   */
  press(...chords: readonly string[]): void {
    for (const chord of chords) {
      const keys = this.keysOf(chord);
      for (const key of keys) this.keyDown(key);
      for (const key of [...keys].reverse()) this.keyUp(key);
    }
  }

  /**
   * Presses a key and holds it. A modifier counts for everything that follows.
   *
   * @param key - `key` or `code` of the event: `'Shift'`, `'a'`, `'ArrowUp'`
   */
  keyDown(key: string): void {
    const repeat = this.keys.has(key);
    this.keys.add(key);
    this.key(key, true, repeat);
  }

  /**
   * Releases a key.
   *
   * @param key - as for `keyDown()`
   */
  keyUp(key: string): void {
    this.keys.delete(key);
    this.key(key, false, false);
  }

  private key(name: string, down: boolean, repeat: boolean): void {
    const { activeElement } = this.element.ownerDocument;
    // A key goes to what has the focus. Without one in the flow it is as if the flow had it.
    const focused = activeElement && this.element.contains(activeElement) ? activeElement : this.element;
    const target = this.resolve(focused);
    const modifiers = this.modifiers();
    const names = keyNames(name, modifiers.shift);
    const event = new KeyboardEvent(down ? 'keydown' : 'keyup', { ...names, repeat, ...this.modifierInit() });
    const sample: KeySample = {
      kind: 'key',
      ...names,
      down,
      repeat,
      modifiers,
      time: this.runtime.clock.now(),
      target,
      inInput: target.editable || target.boundaries.has('nokey'),
      ...this.nativeOf(event, focused),
    };
    this.send(sample);
  }

  private pointer(type: PointerSample['type'], { pointerId = 1, pointerType = 'mouse' }: PointerOptions): void {
    const base = this.base();
    const button = type === 'move' ? -1 : this.button;
    const buttons = this.pressed.get(pointerId) ?? 0;
    const event = new MouseEvent(nativeNames[type], {
      ...this.eventInit(base.client),
      button: Math.max(0, button),
      buttons,
    });
    const sample: PointerSample = {
      ...base,
      kind: 'pointer',
      type,
      pointerId,
      pointerType,
      isPrimary: pointerType !== 'touch' || pointerId === 1,
      button,
      buttons,
      ...this.nativeOf(event),
    };
    this.send(sample);
  }

  private send(sample: PointerSample | WheelSample | KeySample): void {
    // The input of a production build has nothing to do it with.
    if (!ngDevMode) throw new Error('SampleDriver needs a development build: a production build takes no samples.');
    this.runtime.input.dispatch(sample);
  }

  private base() {
    const { viewport, measurer, clock } = this.runtime;
    const corner = measurer.containerRect() ?? { x: 0, y: 0 };
    const { x, y, zoom } = viewport.viewport();
    return {
      client: { x: this.point.x + corner.x, y: this.point.y + corner.y },
      container: this.point,
      flow: pointToRendererPoint(this.point, [x, y, zoom]),
      modifiers: this.modifiers(),
      time: clock.now(),
      target: this.resolve(this.underPointer()),
    };
  }

  private modifiers(): ModifierKeys {
    const { keys } = this;
    return { shift: keys.has('Shift'), control: keys.has('Control'), alt: keys.has('Alt'), meta: keys.has('Meta') };
  }

  private modifierInit(): EventModifierInit {
    const { shift, control, alt, meta } = this.modifiers();
    return { shiftKey: shift, ctrlKey: control, altKey: alt, metaKey: meta, bubbles: true, cancelable: true };
  }

  private eventInit({ x, y }: XYPosition): MouseEventInit {
    return { ...this.modifierInit(), clientX: x, clientY: y };
  }

  /** The event for the payload of an output. It is not dispatched, so it is told where it happened. */
  private nativeOf<Native extends Event>(event: Native, target: Element = this.underPointer()) {
    Object.defineProperty(event, 'target', { value: target });
    return {
      event,
      preventDefault: () => {
        event.preventDefault();
      },
    };
  }

  private underPointer(): Element {
    return this.over ?? this.findPane();
  }

  private resolve(element: Element): FlowTarget {
    return this.runtime.elements.resolve(pathOf(element), this.element);
  }

  /** The element that is the pane, or the one of the flow where it has none. */
  private findPane(): Element {
    const isPane = (element: Element): boolean => this.resolve(element).part.kind === 'pane';
    if (!this.pane?.isConnected) this.pane = [...this.element.querySelectorAll('*')].find(isPane);
    return this.pane ?? this.element;
  }

  private centre(): XYPosition {
    const { width, height } = this.runtime.viewport.size();
    return { x: width / 2, y: height / 2 };
  }

  /** The keys of a chord; of the first one when there are several. */
  private keysOf(keyCode: KeyCode): readonly string[] {
    const isMac = this.element.ownerDocument.defaultView?.navigator.userAgent.includes('Mac') ?? false;
    return parseKeyCode(keyCode, isMac)[0] ?? [];
  }
}

const listed = (buttons: false | readonly number[]): number => (buttons === false ? 0 : (buttons[0] ?? 0));
