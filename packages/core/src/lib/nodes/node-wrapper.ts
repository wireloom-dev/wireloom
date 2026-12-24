import {
  Component,
  ElementRef,
  Renderer2,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { errorMessages, type Node } from '@wireloom/kernel';
import {
  ENTITY_ORIGIN,
  FLOW_ID,
  FlowDiagnostics,
  FlowOptions,
  NODE_CONTEXT,
  NODE_ID,
  NodesState,
  WlNode,
  shallowEqual,
} from '@wireloom/primitives';
import { Handle } from '../handle';
import { createAttributeWriter } from '../handle/attribute-writer';
import { NodeTypeRegistry } from '../types/type-registry';
import { toAttributes, type Attributes } from './node-attributes';
import { NodeHost } from './node-host';
import { lookOf } from './node-look';

/*
 * The classes and attributes are those of upstream's NodeWrapper, packages/react/src/components/NodeWrapper/index.tsx
 * at 510a0c407862637b4ee4e8c43ef17174e770fce0, and the built-in looks those of packages/react/src/components/Nodes.
 */

/**
 * The element of one node: `wlNode` with the classes and the attributes of upstream, around the look of its type.
 *
 * What changes with the node is written by an effect and not by `host` bindings, which belong to the view of the
 * list: there, every change of one node would run all of them.
 */
@Component({
  selector: 'div[wlKitNode]',
  imports: [Handle, NodeHost],
  template: `
    @if (look().custom; as custom) {
      <ng-container [wlKitNodeHost]="custom" />
    } @else {
      @let type = look().type;
      @if (type === 'default' || type === 'output') {
        <wl-handle type="target" [position]="node.targetPosition() ?? 'top'" [connectable]="node.isConnectable()" />
      }
      @if (type !== 'group') {
        {{ node.data()['label'] }}
      }
      @if (type === 'default' || type === 'input') {
        <wl-handle type="source" [position]="node.sourcePosition() ?? 'bottom'" [connectable]="node.isConnectable()" />
      }
    }
  `,
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [{ directive: WlNode, inputs: ['id'] }],
  // The array defines the node; the directive only shows it.
  providers: [{ provide: ENTITY_ORIGIN, useValue: 'array' }],
  host: { class: 'angular-flow__node' },
})
export class NodeWrapper {
  private readonly id = inject(NODE_ID);
  private readonly nodes = inject(NodesState);
  private readonly options = inject(FlowOptions);
  private readonly flowId = inject(FLOW_ID);

  protected readonly node = inject(NODE_CONTEXT);

  private readonly types = inject(NodeTypeRegistry);
  protected readonly look = computed(() => lookOf(this.node.type() ?? 'default', this.types), { equal: shallowEqual });

  constructor() {
    const write = createAttributeWriter(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement, inject(Renderer2));
    const diagnostics = inject(FlowDiagnostics);
    effect(() => {
      const id = this.id();
      const node = this.nodes.node(id);
      const { type, unknown } = this.look();
      write(this.classes(node, type), this.attributes(id, node));
      if (unknown === undefined) return;
      untracked(() => {
        diagnostics.report('003', errorMessages.error003(unknown));
      });
    });
  }

  private classes(node: Node | undefined, type: string): string[] {
    const names = [`angular-flow__node-${type}`];
    const add = (text: string | undefined): void => {
      if (text) for (const name of text.split(/\s+/)) if (name && !names.includes(name)) names.push(name);
    };
    add(node?.class);
    add(node?.className);
    if (node?.draggable ?? this.options.get('nodesDraggable')()) add(this.options.get('noPanClass')());
    return names;
  }

  private attributes(id: string, node: Node | undefined): Attributes {
    const isFocusable = node?.focusable ?? this.options.get('nodesFocusable')();
    const role = node?.ariaRole ?? (isFocusable ? 'group' : undefined);
    const attributes: Record<string, string> = {
      'data-id': id,
      'data-testid': `wl__node-${id}`,
      'aria-roledescription': 'node',
    };
    if (isFocusable) attributes['tabindex'] = '0';
    if (role !== undefined) attributes['role'] = role;
    if (!this.options.get('disableKeyboardA11y')()) {
      attributes['aria-describedby'] = `angular-flow__node-desc-${this.flowId()}`;
    }
    if (node?.ariaLabel !== undefined) attributes['aria-label'] = node.ariaLabel;
    return node?.domAttributes ? Object.assign(attributes, toAttributes(node.domAttributes)) : attributes;
  }
}
