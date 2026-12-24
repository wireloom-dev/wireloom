import { reflectComponentType, type EnvironmentProviders, type Provider, type Type } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';

/** What a server does not have. */
const browserGlobals = [
  'window',
  'document',
  'navigator',
  'ResizeObserver',
  'IntersectionObserver',
  'MutationObserver',
  'requestAnimationFrame',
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

/**
 * Renders a component as a server does and returns the HTML inside its element. Any use of a global
 * of the browser fails, so the test also proves that nothing was attached or measured.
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
  const restoreDomClasses = saveDomClasses();
  const saved = browserGlobals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const [name, descriptor] of saved) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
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
        bootstrapApplication(component, { providers: [provideServerRendering(), ...providers] }, context),
      { document: `<html><head></head><body><${selector}></${selector}></body></html>`, url: '/' },
    );
    if (touched.length > 0) throw new Error(`Used on the server: ${touched.join(', ')}.`);
    return new RegExp(`<${selector}[^>]*>([\\s\\S]*)</${selector}>`).exec(html)?.[1] ?? '';
  } finally {
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
    // After the guards above, because one of them is on a class as well.
    restoreDomClasses();
  }
}
