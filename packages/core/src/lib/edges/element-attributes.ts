import { Directive, ElementRef, Renderer2, inject, input, type DoCheck } from '@angular/core';
import { createValueWriter, type AttributeValues } from '../handle/attribute-writer';

/**
 * Writes the attributes of an element from one object, so that the `domAttributes` of the
 * application win over the ones of the library, as upstream.
 */
@Directive({ selector: '[wlKitAttributes]' })
export class ElementAttributes implements DoCheck {
  private readonly write = createValueWriter(inject<ElementRef<Element>>(ElementRef).nativeElement, inject(Renderer2));

  /** The attributes by name. `null` leaves one out. */
  readonly wlKitAttributes = input.required<AttributeValues>();

  private written: AttributeValues | undefined;

  /** Not `ngOnChanges`, for which Angular notes the input of every edge. */
  ngDoCheck(): void {
    const attributes = this.wlKitAttributes();
    if (attributes === this.written) return;
    this.written = attributes;
    this.write(attributes);
  }
}
