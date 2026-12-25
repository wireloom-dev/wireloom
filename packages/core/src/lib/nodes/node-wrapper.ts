import { Component, ElementRef, Renderer2, ViewEncapsulation, inject, signal } from '@angular/core';
import { errorMessages, type Node } from '@wireloom/kernel';
import { WlNodeView, type NodeContext } from '@wireloom/primitives';
import { Handle } from '../handle';
import { createAttributeWriter, type AttributeValues } from '../handle/attribute-writer';
import { toAttributes } from './node-attributes';
import { NodeHost } from './node-host';
import { NodeSurroundings } from './node-surroundings';

/*
 * The classes and attributes are those of upstream's NodeWrapper, packages/react/src/components/NodeWrapper/index.tsx
 * at 510a0c407862637b4ee4e8c43ef17174e770fce0, and the built-in looks those of packages/react/src/components/Nodes.
 */

/**
 * The element of one node: `wlNodeView` with the classes and the attributes of upstream, around the look of its type.
 *
 * What changes with the node is written with the rest of `wlNodeView` and not by `host` bindings, which belong to the
 * view of the list: there, every change of one node would run all of them.
 */
@Component({
  selector: 'div[wlKitNode]',
  imports: [Handle, NodeHost],
  template: `
    <!-- A container and not a block, because each block costs every node a view. -->
    <ng-container [wlKitNodeHost]="look().custom ?? builtIn" />
    <ng-template #builtIn>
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
    </ng-template>
  `,
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [{ directive: WlNodeView, inputs: ['id'] }],
  host: { class: 'angular-flow__node' },
})
export class NodeWrapper {
  private readonly view = inject(WlNodeView);
  private readonly around = inject(NodeSurroundings);

  protected readonly look = signal(this.around.look('default'));

  /** Made only for a look that reads it. */
  protected get node(): NodeContext {
    return this.view.context;
  }

  constructor() {
    const write = createAttributeWriter(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement, inject(Renderer2));
    const { nodes, diagnostics } = this.around;
    let type = 'default';
    let written: readonly unknown[] = [];
    this.view.alsoWrite(() => {
      const id = this.view.id();
      const node = nodes.node(id);
      // A node that goes keeps its look, because its view is still there. An empty name is no name, as upstream.
      if (node) type = node.type === undefined || node.type === '' ? 'default' : node.type;
      const look = this.around.look(type);
      const settings = this.around.settings();
      // Another object with another position or size is the usual change, and nothing of it is written here.
      const next = [id, look, settings, ...ingredientsOf(node)];
      if (!node?.domAttributes && next.every((value, i) => value === written[i])) return;
      written = next;
      this.look.set(look);
      write(classesOf(node, look.type, settings), attributesOf(id, node, settings));
      if (look.unknown !== undefined) diagnostics.report('003', errorMessages.error003(look.unknown));
    });
  }
}

type Settings = ReturnType<NodeSurroundings['settings']>;

/** The fields of a node the classes and attributes are made of. */
const ingredientsOf = (node: Node | undefined): readonly unknown[] => [
  node?.class,
  node?.className,
  node?.draggable,
  node?.focusable,
  node?.ariaRole,
  node?.ariaLabel,
  labelOf(node),
  node?.domAttributes,
];

function classesOf(node: Node | undefined, type: string, { draggable, noPanClass }: Settings): string[] {
  const names = [`angular-flow__node-${type}`];
  const add = (text: string | undefined): void => {
    if (text) for (const name of text.split(/\s+/)) if (name && !names.includes(name)) names.push(name);
  };
  add(node?.class);
  add(node?.className);
  if (node?.draggable ?? draggable) add(noPanClass);
  return names;
}

/** What the node is called in its data. Data written without types may be missing. */
function labelOf(node: Node | undefined): string {
  const data = node?.data;
  const label = data?.['label'];
  return typeof label === 'string' ? label : '';
}

function attributesOf(
  id: string,
  node: Node | undefined,
  { focusable, describedBy, messages }: Settings,
): AttributeValues {
  const isFocusable = node?.focusable ?? focusable;
  const role = node?.ariaRole ?? (isFocusable ? 'group' : null);
  const attributes: AttributeValues = {
    'data-id': id,
    'data-testid': `wl__node-${id}`,
    'aria-roledescription': messages['node.ariaRoleDescription'],
    tabindex: isFocusable ? '0' : null,
    role,
    'aria-describedby': describedBy,
    // What is reached needs a name. An element without a role may not have one.
    'aria-label': node?.ariaLabel ?? (role && (labelOf(node) || messages['node.ariaLabel']({ id }))),
  };
  return node?.domAttributes ? Object.assign(attributes, toAttributes(node.domAttributes)) : attributes;
}
