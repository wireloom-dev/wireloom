import { Component } from '@angular/core';
import { Headless } from './headless';
import { Portals } from './portals';
import { Sized } from './sized';

/** Flows far down a long page. Each hydrates when somebody scrolls to it. */
@Component({
  selector: 'app-deferred',
  imports: [Headless, Portals, Sized],
  template: `
    <p>Scroll down.</p>
    <div class="space"></div>
    @defer (hydrate on viewport) {
      <app-sized data-testid="kit" />
    }
    <div class="space"></div>
    @defer (hydrate on viewport) {
      <app-headless data-testid="headless" />
    }
    <div class="space"></div>
    @defer (hydrate on viewport) {
      <app-portals data-testid="portals" />
    }
  `,
  styles: '.space { height: 2000px; }',
})
export class Deferred {}
