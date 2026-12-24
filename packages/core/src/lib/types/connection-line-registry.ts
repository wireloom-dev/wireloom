import { computed, signal, type Signal, type TemplateRef, type Type } from '@angular/core';
import type { Unregister } from '@wireloom/primitives';

/**
 * What draws the connection line of a flow, when the application has something of its own: the
 * template `wlConnectionLine`, else the component of `connectionLineComponent`.
 */
export class ConnectionLineRegistry {
  private readonly component = signal<Signal<Type<unknown> | undefined> | null>(null);
  private readonly templates = signal<readonly TemplateRef<unknown>[]>([]);

  /** The template or the component; `undefined` for the built-in line. */
  readonly view: Signal<TemplateRef<unknown> | Type<unknown> | undefined> = computed(
    () => this.templates().at(-1) ?? this.component()?.(),
  );

  /**
   * Adds a template.
   *
   * @param template - the template
   */
  add(template: TemplateRef<unknown>): Unregister {
    this.templates.update((templates) => [...templates, template]);
    return () => {
      this.templates.update((templates) => templates.filter((other) => other !== template));
    };
  }

  /**
   * Follows an input. For `<wire-loom>` only.
   *
   * @param component - the input `connectionLineComponent`
   */
  connect(component: Signal<Type<unknown> | undefined>): void {
    this.component.set(component);
  }
}
