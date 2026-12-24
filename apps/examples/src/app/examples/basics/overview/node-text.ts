import { Component, input } from '@angular/core';
import { WlNoDrag } from '@wireloom/core';

/** What a node of the overview says: plain text, a part in bold and a link, each if the node has it. */
export interface NodeText {
  readonly [key: string]: unknown;
  readonly label: string;
  readonly strong?: string;
  readonly href?: string;
}

@Component({
  selector: 'app-node-text',
  imports: [WlNoDrag],
  template: `
    {{ text().label }}
    @if (text().href; as href) {
      <a wlNoDrag target="_blank" rel="noopener noreferrer" [href]="href">{{ text().strong }}</a>
    } @else if (text().strong; as strong) {
      <strong>{{ strong }}</strong>
    }
  `,
})
export class NodeLabel {
  readonly text = input.required<NodeText>();
}
