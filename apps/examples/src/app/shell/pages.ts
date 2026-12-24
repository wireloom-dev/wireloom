import { InjectionToken, type Type } from '@angular/core';

/** One page of the generated registry (tools/examples/generate-routes.mjs). */
export interface Page {
  /** The directory above the page: the group of an example, the area of a test page. */
  readonly group: string;
  /** The directory of the page, which is the last part of its address. */
  readonly name: string;
  readonly load: () => Promise<{ default: Type<unknown> }>;
}

export interface Pages {
  /** `examples/<group>/<name>/<name>.ts`, served at `/examples/<name>`. */
  readonly examples: readonly Page[];
  /** `generic-tests/<area>/<name>/<name>.ts`, served at `/tests/generic/<area>/<name>`. */
  readonly tests: readonly Page[];
}

/** The pages the navigation offers. */
export const PAGES = new InjectionToken<Pages>('PAGES');

/** `color-mode` as a person reads it: `Color mode`. */
export function titleOf(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1).replaceAll('-', ' ');
}
