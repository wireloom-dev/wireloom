import { inject, reflectComponentType, type EnvironmentProviders, type Provider, type Type } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { ServerClock } from '../clock';
import { provideFlowBehavior } from '../config';
import { InputPipeline } from '../contracts';
import { DefaultInputPipeline } from '../input/default-input-pipeline';
import type { Unregister } from '../types';
import { noop } from '../utils/noop';

/** What a server does not have, or, as the timers, must not use: its page is sent before they run. */
const browserGlobals = [
  'window',
  'document',
  'navigator',
  'ResizeObserver',
  'IntersectionObserver',
  'MutationObserver',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
  'setTimeout',
  'setInterval',
  'getComputedStyle',
  'matchMedia',
  'localStorage',
] as const;

/**
 * The classes of the DOM. The server platform of Angular writes its own over them and leaves them there. Spec
 * files share their globals, so in the next one an element of the test DOM would be no `Node` any more.
 */
function saveDomClasses(): () => void {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = Object.getOwnPropertyNames(globalThis)
    .filter((name) => /^[A-Z]/.test(name))
    .map((name) => [name, globals[name]] as const);
  return () => {
    for (const [name, value] of saved) if (!Object.is(globals[name], value)) globals[name] = value;
  };
}

/** Tells when a flow asks the clock of the server for time. It has the class of its own on the server only. */
function watchClock(heard: (what: string) => void): () => void {
  const clock = ServerClock.prototype;
  const { frame, timeout } = Object.getOwnPropertyDescriptors(clock);
  const saved = { frame, timeout };
  for (const request of ['frame', 'timeout'] as const) {
    clock[request] = function (this: ServerClock) {
      heard(`clock.${request}()`);
      return (saved[request].value as () => Unregister).call(this);
    };
  }
  return () => {
    Object.defineProperties(clock, saved);
  };
}

/** Tells when something attaches the input pipeline of a flow. A test that replaces it looks after that itself. */
const watchInput = (heard: (what: string) => void): Provider =>
  provideFlowBehavior(() => {
    const input = inject(InputPipeline);
    if (!(input instanceof DefaultInputPipeline)) return;
    const attach = input.attach.bind(input);
    input.attach = (root) => {
      heard('input.attach()');
      return attach(root);
    };
  });

/**
 * Renders a component as a server does and returns the HTML inside its element. Any use of a global
 * of the browser fails, and so does a flow that schedules something or attaches its input, so the test also
 * proves that nothing was attached or measured.
 *
 * @param component - a component with an element selector
 * @param providers - providers of the application
 */
export async function renderOnServer(
  component: Type<unknown>,
  providers: readonly (Provider | EnvironmentProviders)[] = [],
): Promise<string> {
  const selector = reflectComponentType(component)?.selector ?? '';
  const touched: string[] = [];
  const heard = (what: string): void => {
    touched.push(what);
  };
  const restoreDomClasses = saveDomClasses();
  const stopWatching = watchClock(heard);
  const saved = browserGlobals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const [name, descriptor] of saved) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      // The test runner sets its timers whenever it reports something. They are what is there afterwards anyway.
      set: noop,
      get(): unknown {
        // Angular looks at some of them, and in a test it shares the DOM adapter of the browser. Only
        // the code under test must not.
        const caller = new Error().stack?.split('\n')[2] ?? '';
        if (caller.includes('node_modules'))
          return descriptor?.get ? descriptor.get.call(globalThis) : descriptor?.value;
        touched.push(name);
        return undefined;
      },
    });
  }
  try {
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(
          component,
          { providers: [provideServerRendering(), ...providers, watchInput(heard)] },
          context,
        ),
      { document: `<html><head></head><body><${selector}></${selector}></body></html>`, url: '/' },
    );
    if (touched.length > 0) throw new Error(`Used on the server: ${touched.join(', ')}.`);
    return new RegExp(`<${selector}[^>]*>([\\s\\S]*)</${selector}>`).exec(html)?.[1] ?? '';
  } finally {
    stopWatching();
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
    // After the guards above, because one of them is on a class as well.
    restoreDomClasses();
  }
}
