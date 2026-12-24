import { Component, Directive, ViewEncapsulation } from '@angular/core';
import { Wireloom, injectFlowRuntime } from '@wireloom/core';
import { Page, bound, open } from './flow.test-d';

it('WP-406: the flow says what is under a pointer that went down outside it', async () => {
  let found: ReturnType<typeof injectFlowRuntime> | undefined;
  @Directive({ selector: '[appFind]' })
  class Find {
    constructor() {
      found = injectFlowRuntime();
    }
  }
  @Component({
    imports: [Find, Wireloom],
    styleUrl: '../../../core/styles/style.css',
    encapsulation: ViewEncapsulation.None,
    template: `<wire-loom
      appFind
      style="position: fixed; inset: 0; display: block; width: 800px; height: 600px"
      ${bound}
    />`,
  })
  class Target extends Page {}
  await open(Target);
  expect(found?.input.hitTest({ x: 200, y: 300 }).part.kind).toBe('pane');
});
