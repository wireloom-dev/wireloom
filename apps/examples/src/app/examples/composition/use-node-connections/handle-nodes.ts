import { Component, input } from '@angular/core';
import { CountedHandle } from './counted-handle';

@Component({
  selector: 'app-single-handle-node',
  imports: [CountedHandle],
  template: `
    <app-counted-handle type="target" />
    <div>node {{ id() }}</div>
    <app-counted-handle type="source" />
  `,
  host: { class: 'card' },
})
export class SingleHandleNode {
  readonly id = input.required<string>();
}

@Component({
  selector: 'app-multi-handle-node',
  imports: [CountedHandle],
  template: `
    <app-counted-handle type="target" handleId="t1" top="10px" />
    <app-counted-handle type="target" handleId="t2" top="26px" />
    <div>node {{ id() }}</div>
    <app-counted-handle type="source" handleId="s1" top="10px" />
    <app-counted-handle type="source" handleId="s2" top="26px" />
  `,
  host: { class: 'card' },
})
export class MultiHandleNode {
  readonly id = input.required<string>();
}
