import { InjectionToken, Injector, inject, runInInjectionContext, type Provider } from '@angular/core';

/** One registration for an extension point. Made by `with…()` and `provideFlow…()` functions. */
export type Extension<T> =
  | {
      /** The value that was registered. */
      readonly value: T;
      /** Whether the library registered it. Built-in values come before all others. */
      readonly builtIn: boolean;
    }
  | {
      /** The registrations of the injectors above. */
      readonly outer: readonly Extension<T>[] | null;
    };

/** A token that collects values from every injector level. */
export type ExtensionToken<T> = InjectionToken<readonly Extension<T>[]>;

function provide<T>(token: ExtensionToken<T>, factory: () => T, builtIn: boolean): Provider[] {
  return [
    // Multi providers of a child injector hide the ones of its parent, so each level links to the next.
    {
      provide: token,
      multi: true,
      useFactory: (): Extension<T> => ({ outer: inject(token, { skipSelf: true, optional: true }) }),
    },
    { provide: token, multi: true, useFactory: (): Extension<T> => ({ value: factory(), builtIn }) },
  ];
}

/**
 * Registers a value for an extension point, for an application, a route or a component.
 *
 * @param token - the extension point
 * @param factory - makes the value, in the injection context of the injector it is provided in
 */
export function provideExtension<T>(token: ExtensionToken<T>, factory: () => T): Provider[] {
  return provide(token, factory, false);
}

/**
 * Registers a value of the library. It comes before the values of the application, so the
 * application can add to it, replace it or remove it.
 *
 * @param token - the extension point
 * @param factory - makes the value, in the injection context of the flow
 */
export function provideBuiltIn<T>(token: ExtensionToken<T>, factory: () => T): Provider[] {
  return provide(token, factory, true);
}

/**
 * Registers values of the library that need no injection context.
 *
 * @param token - the extension point
 * @param values - the values, in this order
 */
export function provideBuiltIns<T>(token: ExtensionToken<T>, ...values: readonly T[]): Provider[] {
  return values.flatMap((value) => provideBuiltIn(token, () => value));
}

/**
 * Everything registered for an extension point: the values of the library, then the ones of the
 * application from the outermost injector to the nearest, each in the order it was provided.
 *
 * @param token - the extension point
 */
export function injectExtensions<T>(token: ExtensionToken<T>): T[] {
  const { builtIn, added } = injectRegistered(token);
  return [...builtIn, ...added];
}

/**
 * The functions registered for an extension point, each of which runs in the injection context of the flow.
 *
 * @param token - the extension point
 */
export function injectModifiers<Input extends unknown[], Output>(
  token: ExtensionToken<(...input: Input) => Output>,
): ((...input: Input) => Output)[] {
  const injector = inject(Injector);
  return injectExtensions(token).map(
    (modifier) =>
      (...input) =>
        runInInjectionContext(injector, () => modifier(...input)),
  );
}

/**
 * The same, with the values of the library apart from the ones of the application.
 *
 * @param token - the extension point
 */
export function injectRegistered<T>(token: ExtensionToken<T>): { readonly builtIn: T[]; readonly added: T[] } {
  const builtIn: T[] = [];
  const added: T[] = [];
  const seen = new Set<readonly Extension<T>[]>();
  const collect = (entries: readonly Extension<T>[] | null): void => {
    // Several registrations of one level link to the same outer list.
    if (!entries || seen.has(entries)) return;
    seen.add(entries);
    for (const entry of entries) if ('outer' in entry) collect(entry.outer);
    for (const entry of entries) if ('value' in entry) (entry.builtIn ? builtIn : added).push(entry.value);
  };
  collect(inject(token, { optional: true }));
  return { builtIn, added };
}
