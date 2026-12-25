import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { KeyEvents } from './key-events';

describe('key events', () => {
  it('shares one set of listeners per target and removes it with the last handler', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const events = TestBed.inject(KeyEvents);
    const heard: (string | null)[] = [];
    const handler = (event: KeyboardEvent | null): void => void heard.push(event && `${event.type} ${event.key}`);
    const first = events.listen(document, handler);
    const second = events.listen(document, handler);
    expect(add).toHaveBeenCalledTimes(2);

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    expect(heard).toEqual(['keydown a', 'keydown a']);
    first();
    first();
    document.body.dispatchEvent(new KeyboardEvent('keyup', { key: 'a', bubbles: true }));
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('contextmenu'));
    expect(heard.slice(2)).toEqual(['keyup a', null, null]);
    expect(remove).not.toHaveBeenCalled();

    second();
    expect(remove).toHaveBeenCalledTimes(2);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', bubbles: true }));
    expect(heard).toHaveLength(5);
  });

  describe('a modifier whose release was not told', () => {
    const listenTo = () => {
      const heard: (string | null)[] = [];
      const stop = TestBed.inject(KeyEvents).listen(document, (event) => {
        heard.push(event && `${event.type} ${event.key}/${event.code}`);
      });
      const type = (name: string, key: string, code: string, flags: KeyboardEventInit = {}): void => {
        document.body.dispatchEvent(new KeyboardEvent(name, { key, code, bubbles: true, ...flags }));
      };
      return { heard, stop, type };
    };

    const press = (init: MouseEventInit): void => {
      TestBed.inject(KeyEvents).compare(new MouseEvent('pointerdown', init));
    };

    it.each<[string, (keys: ReturnType<typeof listenTo>) => void]>([
      [
        'the next key',
        ({ type }) => {
          type('keydown', 'a', 'KeyA');
        },
      ],
      [
        'a press of the mouse',
        () => {
          press({});
        },
      ],
      [
        'a turn of the wheel',
        () => {
          TestBed.inject(KeyEvents).compare(new WheelEvent('wheel'));
        },
      ],
    ])('comes up once with %s', (_, next) => {
      const keys = listenTo();
      keys.type('keydown', 'Shift', 'ShiftLeft', { shiftKey: true });
      next(keys);
      next(keys);
      expect(keys.heard.slice(0, 2)).toEqual(['keydown Shift/ShiftLeft', 'keyup Shift/ShiftLeft']);
      expect(keys.heard.filter((entry) => entry?.startsWith('keyup'))).toHaveLength(1);
      keys.stop();
    });

    it('stays down while the flags say so, and is forgotten with the focus of the window', () => {
      const { heard, stop, type } = listenTo();
      type('keydown', 'Shift', 'ShiftLeft', { shiftKey: true });
      type('keydown', 'Shift', 'ShiftRight', { shiftKey: true });
      type('keyup', 'Shift', 'ShiftLeft', { shiftKey: true });
      press({ shiftKey: true });
      expect(heard).toHaveLength(3);
      window.dispatchEvent(new Event('blur'));
      press({});
      expect(heard.slice(3)).toEqual([null]);
      stop();
      press({});
      expect(heard).toHaveLength(4);
    });
  });

  it('listens to nothing on the server', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const target = new EventTarget();
    const add = vi.spyOn(target, 'addEventListener');
    TestBed.inject(KeyEvents).listen(target, () => undefined)();
    expect(add).not.toHaveBeenCalled();
  });
});
