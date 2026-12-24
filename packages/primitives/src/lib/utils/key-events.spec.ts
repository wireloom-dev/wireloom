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

  it('listens to nothing on the server', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const target = new EventTarget();
    const add = vi.spyOn(target, 'addEventListener');
    TestBed.inject(KeyEvents).listen(target, () => undefined)();
    expect(add).not.toHaveBeenCalled();
  });
});
