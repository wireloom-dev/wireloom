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
    const next = this.wlKitAttributes();
    for (const [name, value] of Object.entries({ ...blank(this.written), ...next })) {
      // The one attribute whose name in React data differs from the one in SVG.
      const attribute = name === 'tabIndex' ? 'tabindex' : name;
      // A handler as text would be code from data.
      if (value === this.written[name] || /^on/i.test(name)) continue;
      if (value === null || value === undefined) this.renderer.removeAttribute(this.element, attribute);
      else this.renderer.setAttribute(this.element, attribute, String(value));
    }
    this.written = next;
  }
}

/** The same names without values. */
const blank = (attributes: DomAttributes): DomAttributes =>
  Object.fromEntries(Object.keys(attributes).map((name) => [name, undefined]));
