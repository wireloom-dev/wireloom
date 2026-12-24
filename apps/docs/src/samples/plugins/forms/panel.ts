import { Component, input } from '@angular/core';
import { FormField } from '@angular/forms/signals';
import { injectNodeForm } from '@wireloom/plugins/forms';

/** Inside `<wire-loom>` or `<wl-flow-provider>`, for example in a `<wl-panel>`. */
@Component({
  selector: 'app-title-panel',
  imports: [FormField],
  template: `<input aria-label="Title" [formField]="form.title" />`,
})
export class TitlePanel {
  /** The selected node, `null` without one. */
  readonly nodeId = input.required<string | null>();

  protected readonly form = injectNodeForm<{ title: string }>(undefined, {
    nodeId: this.nodeId,
    label: 'rename',
    defaults: { title: '' },
  });
}
