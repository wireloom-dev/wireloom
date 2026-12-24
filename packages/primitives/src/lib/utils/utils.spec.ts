import { InjectionToken, Injector, runInInjectionContext, signal, type Provider } from '@angular/core';
import { readMaybeSignal, toOptionalBoolean, toOptionalNumber } from './coerce';
import { injectExtensions, provideBuiltIn, provideExtension, type ExtensionToken } from './extensions';
import { injectLazy } from './inject-lazy';
import { whenReady } from './maybe-promise';
import { noop } from './noop';
import { notImplemented } from './not-implemented';
import { shallowEqual } from './shallow-equal';

describe('coercion', () => {
  it('keeps what nobody set', () => {
    expect([toOptionalBoolean(undefined), toOptionalBoolean(''), toOptionalBoolean('false')]).toEqual([
      undefined,
      true,
      false,
    ]);
    expect([toOptionalNumber(undefined), toOptionalNumber(null), toOptionalNumber('2')]).toEqual([
      undefined,
      undefined,
      2,
    ]);
    expect([readMaybeSignal(1), readMaybeSignal(signal(2))]).toEqual([1, 2]);
  });
});

describe('shallowEqual', () => {
  it.each([
    [1, 1, true],
    [1, 2, false],
    [NaN, NaN, true],
    [null, {}, false],
    [{ a: 1 }, { a: 1 }, true],
    [{ a: 1 }, { a: 2 }, false],
    [{ a: undefined }, { b: undefined }, false],
    [{ a: 1 }, { a: 1, b: 2 }, false],
    [[1, 2], [1, 2], true],
    [[1], { 0: 1 }, false],
    [new Set([1]), new Set([1]), true],
    [new Set([1]), new Set([2]), false],
    [new Set([1]), new Set([1, 2]), false],
    [new Map([[1, 1]]), new Map([[1, 1]]), true],
    [new Map([[1, 1]]), new Map([[1, 2]]), false],
    [new Map(), new Map([[1, 2]]), false],
  ])('%o and %o: %s', (a, b, equal) => {
    expect(shallowEqual(a, b)).toBe(equal);
  });
});

describe('whenReady', () => {
  it('is synchronous for a value that is there', async () => {
    expect(whenReady(1, (value) => value + 1)).toBe(2);
    expect(await whenReady(Promise.resolve(1), (value) => value + 1)).toBe(2);
  });
});

describe('extension points', () => {
  const token: ExtensionToken<string> = new InjectionToken('names');
  const level = (parent: Injector, ...providers: Provider[]) => Injector.create({ parent, providers });
  const names = (injector: Injector) => runInInjectionContext(injector, () => injectExtensions(token));

  it('collects every level, the library first and the nearest last', () => {
    expect(names(Injector.NULL)).toEqual([]);
    const outer = level(
      Injector.NULL,
      provideExtension(token, () => 'application 1'),
      provideExtension(token, () => 'application 2'),
    );
    const between = level(outer);
    const flow = level(
      between,
      provideExtension(token, () => 'component'),
      provideBuiltIn(token, () => 'library'),
    );
    expect(names(flow)).toEqual(['library', 'application 1', 'application 2', 'component']);
    expect(names(between)).toEqual(['application 1', 'application 2']);
  });
});

describe('small helpers', () => {
  it('looks a service up when it is needed', () => {
    const later = new InjectionToken<number>('later');
    let made = 0;
    const injector = level(later, () => ++made);
    const read = runInInjectionContext(injector, () => injectLazy(later));
    expect(made).toBe(0);
    expect([read(), read()]).toEqual([1, 1]);
    expect(noop).not.toThrow();
  });

  it('says who builds a stub', () => {
    expect(() => notImplemented('WP-001', 1)).toThrow('Not implemented yet: WP-001.');
  });

  function level<T>(token: InjectionToken<T>, factory: () => T): Injector {
    return Injector.create({ providers: [{ provide: token, useFactory: factory }] });
  }
});
