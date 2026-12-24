import { Directive, ElementRef, Renderer2, inject, input, type OnChanges } from '@angular/core';
import type { DomAttributes } from '@wireloom/kernel';

/**
 * Writes the attributes of an element from one object, so that the `domAttributes` of the
 * application win over the ones of the library, as upstream.
 */
@Directive({ selector: '[wlKitAttributes]' })
export class ElementAttributes implements OnChanges {
  private readonly renderer = inject(Renderer2);
  private readonly element = inject<ElementRef<Element>>(ElementRef).nativeElement;
  private written: DomAttributes = {};

  /** The attributes by name. `null` and `undefined` leave one out. */
  readonly wlKitAttributes = input.required<DomAttributes>();

  ngOnChanges(): void {
    const { written } = this;
    const next = this.wlKitAttributes();
    for (const name in written) this.write(name, written[name], next[name]);
    for (const name in next) if (!Object.hasOwn(written, name)) this.write(name, undefined, next[name]);
    this.written = next;
  }

  private write(name: string, before: DomAttributes[string], value: DomAttributes[string]): void {
    // A handler as text would be code from data.
    if (value === before || /^on/i.test(name)) return;
    // The one attribute whose name in React data differs from the one in SVG.
    const attribute = name === 'tabIndex' ? 'tabindex' : name;
    if (value === null || value === undefined) this.renderer.removeAttribute(this.element, attribute);
    else this.renderer.setAttribute(this.element, attribute, String(value));
  }
}
