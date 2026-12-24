import { Component, ViewEncapsulation, signal } from '@angular/core';
import { RemountFlow } from './remount-flow';

/**
 * A flow that is destroyed and created again. Angular has no `key`: two branches of an `@if` with the same
 * component are two instances, so the other branch is a new flow, which reads `[defaultNodes]` once more.
 */
@Component({
  selector: 'app-basics-remount',
  imports: [RemountFlow],
  template: `
    <div class="basics remount">
      <button type="button" (click)="mounts.set(mounts() + 1)">Remount flow ({{ mounts() }})</button>
      <div class="remount-flow">
        @if (mounts() % 2 === 0) {
          <app-remount-flow />
        } @else {
          <app-remount-flow />
        }
      </div>
    </div>
  `,
  styles: `
    .remount {
      display: flex;
      flex-direction: column;
    }
    .remount > button {
      padding: 8px;
    }
    .remount-flow {
      flex: 1;
      min-height: 0;
    }
    .remount-flow > app-remount-flow {
      display: block;
      height: 100%;
    }
  `,
  styleUrl: '../basics.css',
  encapsulation: ViewEncapsulation.None,
})
export default class Remount {
  protected readonly mounts = signal(0);
}
