import { Component, ElementRef, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { WlFlow, injectFlowRuntime } from '@wireloom/core';

/** Does on the server what must not be done there, so that the suite can prove that it would notice. */
@Component({ selector: 'app-culprit', template: '{{ seen }}' })
class Culprit {
  private readonly of = inject(ActivatedRoute).snapshot.paramMap.get('of');
  private readonly runtime = injectFlowRuntime();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly seen = this.act();

  private act(): string {
    if (this.of === 'window') return typeof window;
    if (this.of === 'observer') return typeof ResizeObserver;
    if (this.of === 'frame') this.runtime.clock.frame(() => undefined);
    if (this.of === 'timeout') this.runtime.clock.timeout(() => undefined, 10);
    if (this.of === 'listener') this.runtime.input.attach(this.element);
    return '';
  }
}

/** A flow with a part that asks for what a server does not have: `/guilty/window`. */
@Component({
  selector: 'app-guilty',
  imports: [Culprit, WlFlow],
  template: '<div wlFlow class="frame"><app-culprit /></div>',
})
export class Guilty {}
