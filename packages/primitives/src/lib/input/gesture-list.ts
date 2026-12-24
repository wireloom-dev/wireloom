import { Injector, inject, runInInjectionContext } from '@angular/core';
import { FLOW_GESTURES } from '../tokens';
import type { FlowGesture, Unregister } from '../types';
import { injectExtensions } from '../utils/extensions';

/**
 * The gestures of a flow: the ones of the library, then the ones of the application from the
 * outermost injector to the nearest, then the ones a component adds while it lives. The last one
 * with a name wins, except that a component cannot take a name the application has decided about.
 */
export class GestureList {
  private readonly injector = inject(Injector);
  private registered: { readonly byName: Map<string, FlowGesture>; readonly decided: Set<string> } | undefined;
  private added: readonly FlowGesture[] = [];
  private current: readonly FlowGesture[] | undefined;

  /** The gestures in force, the highest priority first. Made when they are first needed, so never on the server. */
  all(): readonly FlowGesture[] {
    return (this.current ??= this.combine());
  }

  /** Adds a gesture until the returned function is called. */
  add(gesture: FlowGesture): Unregister {
    this.added = [...this.added, gesture];
    this.current = undefined;
    return () => {
      this.added = this.added.filter((other) => other !== gesture);
      this.current = undefined;
    };
  }

  private combine(): readonly FlowGesture[] {
    const { byName, decided } = (this.registered ??= runInInjectionContext(this.injector, () => this.create()));
    const result = new Map(byName);
    for (const gesture of this.added) if (!decided.has(gesture.name)) result.set(gesture.name, gesture);
    return [...result.values()].sort((a, b) => b.priority - a.priority);
  }

  private create(): { byName: Map<string, FlowGesture>; decided: Set<string> } {
    const byName = new Map<string, FlowGesture>();
    const decided = new Set<string>();
    // Built-in registrations are all in the injector of the flow, and `injectExtensions` puts them first.
    const own = inject(FLOW_GESTURES, { optional: true }) ?? [];
    const builtIn = own.filter((entry) => 'value' in entry && entry.builtIn).length;
    for (const [position, registration] of injectExtensions(FLOW_GESTURES).entries()) {
      let name: string;
      if (typeof registration === 'function') {
        const gesture = new registration();
        name = gesture.name;
        byName.set(name, gesture);
      } else {
        name = registration.remove;
        byName.delete(name);
      }
      if (position >= builtIn) decided.add(name);
    }
    return { byName, decided };
  }
}
