import { Component, computed, effect, input, untracked } from '@angular/core';
import { Handle, injectFlow, injectNodeConnections, injectNodesData, type Node } from '@wireloom/core';

export type TextNodeType = Node<{ text: string }, 'text'>;
export type UppercaseNodeType = Node<{ text: string }, 'uppercase'>;
export type ResultNodeType = Node<Record<string, never>, 'result'>;
export type TextGraphNode = TextNodeType | UppercaseNodeType | ResultNodeType;

/** A text the user types, written into the data of the node. */
@Component({
  selector: 'app-text-node',
  imports: [Handle],
  template: `
    <div>node {{ id() }}</div>
    <input
      #field
      class="nodrag"
      [attr.aria-label]="'Text of node ' + id()"
      [value]="data().text"
      (input)="write(field.value)"
    />
    <wl-handle type="source" position="right" />
  `,
  host: { class: 'card' },
})
export class TextNode {
  readonly id = input.required<string>();
  readonly data = input.required<TextNodeType['data']>();

  private readonly flow = injectFlow<TextGraphNode>();

  protected write(text: string): void {
    this.flow.updateNodeData(this.id(), { text });
  }
}

/** Takes the text of the node connected to it and writes it, in capitals, into its own data. */
@Component({
  selector: 'app-uppercase-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" [connectable]="connections().length === 0" />
    <div>uppercase transform</div>
    <wl-handle type="source" position="right" />
  `,
  host: { class: 'card' },
})
export class UppercaseNode {
  readonly id = input.required<string>();

  private readonly flow = injectFlow<TextGraphNode>();
  protected readonly connections = injectNodeConnections({ handleType: 'target' });
  private readonly source = injectNodesData<TextGraphNode>(computed(() => this.connections()[0]?.source));

  constructor() {
    effect(() => {
      const source = this.source();
      const text = source?.type === 'text' ? source.data.text.toUpperCase() : '';
      const id = this.id();
      // Only the text of the source is a reason to write.
      untracked(() => {
        this.flow.updateNodeData(id, { text });
      });
    });
  }
}

/** Shows the texts of every node connected to it. */
@Component({
  selector: 'app-result-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" />
    <div>
      incoming texts:
      @for (text of texts(); track $index) {
        <div>{{ text }}</div>
      } @empty {
        <span>none</span>
      }
    </div>
  `,
  host: { class: 'card' },
})
export class ResultNode {
  private readonly connections = injectNodeConnections({ handleType: 'target' });
  private readonly sources = injectNodesData<TextGraphNode>(
    computed(() => this.connections().map(({ source }) => source)),
  );

  protected readonly texts = computed(() =>
    this.sources().flatMap((node) => (node.type === 'result' ? [] : [node.data.text])),
  );
}
