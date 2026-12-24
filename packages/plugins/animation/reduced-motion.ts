import { signal, type Signal } from '@angular/core';

/** Whether the person has asked for less motion, and a way to hear when that changes. */
export interface ReducedMotion {
  readonly reduced: Signal<boolean>;
  destroy(): void;
}

/**
 * Follows `prefers-reduced-motion`. Where there are no media queries, as on a server, nothing is asked for.
 *
 * @param view - the window
 * @param changed - called after the setting has changed
 */
export function followReducedMotion(view: Window | null, changed: (reduced: boolean) => void): ReducedMotion {
  // jsdom has no media queries, and a stand-in of a test may have no events.
  const query: Partial<MediaQueryList> | undefined = (view as Partial<Window> | null)?.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  );
  const reduced = signal(query?.matches ?? false);
  const listener = ({ matches }: MediaQueryListEvent): void => {
    reduced.set(matches);
    changed(matches);
  };
  query?.addEventListener?.('change', listener);
  return {
    reduced: reduced.asReadonly(),
    destroy: () => query?.removeEventListener?.('change', listener),
  };
}
