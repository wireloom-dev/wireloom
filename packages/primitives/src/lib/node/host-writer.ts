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
  private classes: readonly string[] = [];

  /** Makes these the styles this writer has set. What the application set itself stays. */
  writeStyles(next: Declarations): void {
    const { styles } = this;
    for (const name in styles) {
      if (!Object.hasOwn(next, name)) this.renderer.removeStyle(this.element, name, NAMED);
    }
    for (const name in next) {
      const value = next[name];
      if (value === undefined || styles[name] === value) continue;
      const forced = value.includes('!') && IMPORTANT.test(value);
      this.renderer.setStyle(
        this.element,
        name,
        forced ? value.replace(IMPORTANT, '') : value,
        forced ? FORCED : NAMED,
      );
    }
    this.styles = next;
  }

  /** Makes these the classes this writer has set, with one call: each costs the browser a new class attribute. */
  writeClasses(next: readonly string[]): void {
    const { classes } = this;
    const { classList } = this.element;
    const gone = classes.filter((name) => !next.includes(name));
    const added = next.filter((name) => !classes.includes(name));
    if (gone.length > 0) classList.remove(...gone);
    if (added.length > 0) classList.add(...added);
    this.classes = next;
  }
}
