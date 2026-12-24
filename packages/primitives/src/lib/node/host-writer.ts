import { ElementRef, Renderer2, RendererStyleFlags2, inject } from '@angular/core';
import type { Declarations } from './declarations';

/** The names are the ones of a stylesheet. */
const NAMED = RendererStyleFlags2.DashCase;
const FORCED = (RendererStyleFlags2.DashCase | RendererStyleFlags2.Important) as RendererStyleFlags2;
const IMPORTANT = /\s*!important$/i;

/**
 * Writes the styles and classes of the element a directive is on, and only what differs from the last time.
 *
 * A `host` binding would do the same, but it is evaluated in the view around the element: one moving
 * node would run the view of the whole list (ADR-0019, finding 2). Call it from an `effect`.
 */
export class HostWriter {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly renderer = inject(Renderer2);
  private styles: Declarations = {};
  private classes: Readonly<Record<string, boolean>> = {};

  /** Makes these the styles this writer has set. What the application set itself stays. */
  writeStyles(next: Declarations): void {
    for (const name of Object.keys(this.styles)) {
      if (!Object.hasOwn(next, name)) this.renderer.removeStyle(this.element, name, NAMED);
    }
    for (const [name, value] of Object.entries(next)) {
      if (this.styles[name] === value) continue;
      this.renderer.setStyle(this.element, name, value.replace(IMPORTANT, ''), IMPORTANT.test(value) ? FORCED : NAMED);
    }
    this.styles = next;
  }

  /** Switches classes on and off. */
  writeClasses(next: Readonly<Record<string, boolean>>): void {
    for (const [name, on] of Object.entries(next)) {
      if ((this.classes[name] ?? false) === on) continue;
      if (on) this.renderer.addClass(this.element, name);
      else this.renderer.removeClass(this.element, name);
    }
    this.classes = next;
  }
}
