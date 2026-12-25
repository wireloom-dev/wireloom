import { Directive, ElementRef, Renderer2, inject, input, type OnChanges } from '@angular/core';
import { createAttributeWriter, type AttributeValues } from '../handle/attribute-writer';

/**
 * Writes the attributes of an element from one object, so that the `domAttributes` of the
 * application win over the ones of the library, as upstream.
 */
@Directive({ selector: '[wlKitAttributes]' })
export class ElementAttributes implements OnChanges {
  private readonly write = createAttributeWriter(
    inject<ElementRef<Element>>(ElementRef).nativeElement,
    inject(Renderer2),
  );

  /** The attributes by name. `null` leaves one out. */
  readonly wlKitAttributes = input.required<AttributeValues>();

  ngOnChanges(): void {
    this.write([], this.wlKitAttributes());
  }
}
