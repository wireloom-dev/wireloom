import {
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';

/**
 * The flow as a custom element. Everything in the frame is made by `host.ts`, which uses the DOM and no Angular: a
 * page with another framework, or with none, does the same.
 */
@Component({
  selector: 'app-elements-plain-host',
  template: `<div #host class="plain-host"></div>`,
  styleUrl: './elements-plain-host.css',
  encapsulation: ViewEncapsulation.None,
})
export default class ElementsPlainHost {
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');

  constructor() {
    const destroyRef = inject(DestroyRef);
    // The browser loads the element when the page is there. The server sends the empty frame.
    afterNextRender(() => {
      void import('./host').then(({ startHost }) => {
        if (!destroyRef.destroyed) startHost(this.host().nativeElement);
      });
    });
  }
}
