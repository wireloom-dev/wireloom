import { Component, ViewEncapsulation } from '@angular/core';
import { ExampleFlow } from './example-flow';

/**
 * Two flows on one page. Each `<wire-loom>` has its own state, so no provider is needed; the ids keep
 * their markers and backgrounds apart.
 */
@Component({
  selector: 'app-basics-multi-flows',
  imports: [ExampleFlow],
  template: `
    <div class="basics multi-flows">
      <app-example-flow name="flow-a" />
      <app-example-flow name="flow-b" />
    </div>
  `,
  styles: `
    .multi-flows {
      display: flex;
    }
    .multi-flows app-example-flow {
      flex: 1;
      min-width: 0;
    }
    .multi-flows app-example-flow:first-child {
      border-right: 2px solid #333;
    }
  `,
  styleUrl: '../basics.css',
  encapsulation: ViewEncapsulation.None,
})
export default class MultiFlows {}
