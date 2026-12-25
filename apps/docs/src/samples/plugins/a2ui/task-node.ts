import { Component, computed } from '@angular/core';
import { Handle, injectNodeContext } from '@wireloom/core';

@Component({
  selector: 'app-task-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="top" />
    <b>{{ node.data()['label'] }}</b>
    @if (due(); as date) {
      <time>{{ date }}</time>
    }
    <wl-handle type="source" position="bottom" />
  `,
  styles: `
    :host {
      display: grid;
      padding: 8px 12px;
      border: 1px solid #1a73e8;
      border-radius: 4px;
      background: #fff;
    }
  `,
})
export class TaskNode {
  protected readonly node = injectNodeContext();
  /** The agent has written it, so it may be anything. */
  protected readonly due = computed(() => {
    const due = this.node.data()['due'];
    return typeof due === 'string' ? due : undefined;
  });
}
