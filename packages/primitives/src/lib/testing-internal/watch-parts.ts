import type { Type } from '@angular/core';

/** What Angular compiles into a component or a directive, as far as it is read here. */
interface Definition {
  readonly directiveDefs?: readonly { readonly type: Part }[] | (() => readonly { readonly type: Part }[]) | null;
  readonly hostDirectives?: readonly ({ readonly directive: Part } | (() => readonly { directive: Part }[]))[] | null;
}
type Part = Type<unknown> & { ɵcmp?: Definition; ɵdir?: Definition; ɵfac?: (...given: unknown[]) => unknown };

const definitionOf = (type: Part): Definition | undefined =>
  Object.hasOwn(type, 'ɵcmp') ? type.ɵcmp : Object.hasOwn(type, 'ɵdir') ? type.ɵdir : undefined;

/** The components and directives a type uses: in its template, and on its host. */
function* usedBy({ directiveDefs, hostDirectives }: Definition): Iterable<Part> {
  for (const { type } of (typeof directiveDefs === 'function' ? directiveDefs() : directiveDefs) ?? []) yield type;
  for (const entry of hostDirectives ?? []) {
    for (const { directive } of typeof entry === 'function' ? entry() : [entry]) yield directive;
  }
}

/**
 * Finds every component and directive that is exported or that an exported one uses, and notes which are made. Call
 * it before anything is rendered: Angular keeps the factory of a type once it has used it.
 *
 * @param modules - the namespaces to look in
 * @returns a function that gives the names of those that no test has rendered so far
 */
export function watchParts(...modules: readonly object[]): () => string[] {
  const parts = new Set(modules.flatMap((module) => Object.values(module) as unknown[]).filter(isPart));
  // A set yields what is added to it during the loop.
  for (const part of parts) for (const used of usedBy(definitionOf(part) ?? {})) parts.add(used);

  const missing = new Set(parts);
  for (const part of parts) {
    const factory = part.ɵfac;
    if (!factory) throw new Error(`${part.name} has no factory of its own to watch.`);
    Object.defineProperty(part, 'ɵfac', {
      configurable: true,
      value: (...given: unknown[]) => {
        missing.delete(part);
        return factory(...given);
      },
    });
  }
  return () => [...missing].map(({ name }) => name).sort();
}

function isPart(value: unknown): value is Part {
  return typeof value === 'function' && definitionOf(value as Part) !== undefined;
}
