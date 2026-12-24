import { Component, ElementRef, Renderer2, ViewEncapsulation, computed, effect, inject } from '@angular/core';
import { errorMessages } from '@wireloom/kernel';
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
 * What changes with the node is written by effects and not by `host` bindings, which belong to the view of the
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

  private readonly classes = computed(
    () => {
      const node = this.nodes.node(this.id());
      const names = [`angular-flow__node-${this.look().type}`, node?.class, node?.className];
      if (this.node.draggable()) names.push(this.options.get('noPanClass')());
      return names.flatMap((text) => text?.split(/\s+/) ?? []).filter((name) => name !== '');
    },
    { equal: shallowEqual },
  );

  private readonly attributes = computed(
    (): Attributes => {
      const id = this.id();
      const node = this.nodes.node(id);
      const isFocusable = node?.focusable ?? this.options.get('nodesFocusable')();
      const role = node?.ariaRole ?? (isFocusable ? 'group' : undefined);
      return {
        'data-id': id,
        'data-testid': `wl__node-${id}`,
        ...(isFocusable && { tabindex: '0' }),
        ...(role !== undefined && { role }),
        'aria-roledescription': 'node',
        ...(!this.options.get('disableKeyboardA11y')() && {
          'aria-describedby': `angular-flow__node-desc-${this.flowId()}`,
        }),
        ...(node?.ariaLabel !== undefined && { 'aria-label': node.ariaLabel }),
        ...toAttributes(node?.domAttributes),
      };
    },
    { equal: shallowEqual },
  );

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const renderer = inject(Renderer2);
    const diagnostics = inject(FlowDiagnostics);

    let classes: readonly string[] = [];
    effect(() => {
      const next = this.classes();
      for (const name of classes) if (!next.includes(name)) renderer.removeClass(element, name);
      for (const name of next) if (!classes.includes(name)) renderer.addClass(element, name);
      classes = next;
    });

    let attributes: Attributes = {};
    effect(() => {
      const next = this.attributes();
      for (const name of Object.keys(attributes)) {
        if (!Object.hasOwn(next, name)) renderer.removeAttribute(element, name);
      }
      for (const [name, value] of Object.entries(next)) {
        if (attributes[name] !== value) renderer.setAttribute(element, name, value);
      }
      attributes = next;
    });

    effect(() => {
      const { unknown } = this.look();
      if (unknown !== undefined) diagnostics.report('003', errorMessages.error003(unknown));
    });
  }
}
