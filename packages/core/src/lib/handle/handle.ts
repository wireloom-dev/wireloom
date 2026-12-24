import { Component, ElementRef, Renderer2, ViewEncapsulation, computed, effect, inject, output } from '@angular/core';
import type { Connection } from '@wireloom/kernel';
import { FLOW_ID, FlowOptions, NODE_ID, WlHandle, injectNodeConnections } from '@wireloom/primitives';

/*
 * The classes and attributes are those of packages/react/src/components/Handle/index.tsx, and when the outputs
 * fire is ported from packages/svelte/src/lib/components/Handle/Handle.svelte, both of xyflow at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */

/**
 * A handle: a place on a node where edges start or end.
 *
 * It is `wlHandle` with the classes and the attributes of upstream. For a handle with markup and a design of
 * your own put `wlHandle` on any element.
 *
 * @example
 * ```html
 * <wl-handle type="source" position="right" />
 * ```
 */
@Component({
  selector: 'wl-handle',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [
    {
      directive: WlHandle,
      inputs: ['type', 'position', 'id', 'connectable', 'connectableStart', 'connectableEnd', 'isValidConnection'],
    },
  ],
  host: { class: 'angular-flow__handle nodrag' },
})
export class Handle {
  private readonly handle = inject(WlHandle);
  private readonly nodeId = inject(NODE_ID, { optional: true });
  private readonly flowId = inject(FLOW_ID);
  private readonly noPanClass = inject(FlowOptions).get('noPanClass');

  /** An edge was connected to this handle. The edges it starts with are not reported. */
  readonly connect = output<Connection>();

  /** An edge was removed from this handle. */
  readonly disconnect = output<Connection>();

  private readonly classes = computed((): readonly string[] => {
    const { type, position, connectable, connectableStart, connectableEnd } = this.handle;
    const { connectingFrom, connectingTo, valid, clickConnecting, connectionIndicator } = this.handle.connection();
    const names = [
      `angular-flow__handle-${position()}`,
      ...this.noPanClass().split(/\s+/),
      type(),
      connectable() && 'connectable',
      connectableStart() && 'connectablestart',
      connectableEnd() && 'connectableend',
      clickConnecting && 'clickconnecting',
      connectingFrom && 'connectingfrom',
      connectingTo && 'connectingto',
      valid && 'valid',
      connectionIndicator && 'connectionindicator',
    ];
    return names.filter((name): name is string => Boolean(name));
  });

  private readonly attributes = computed((): Readonly<Record<string, string | null>> => {
    const { id, type, position } = this.handle;
    const nodeId = this.nodeId?.() ?? null;
    return {
      'data-handleid': id(),
      'data-nodeid': nodeId,
      'data-handlepos': position(),
      'data-id': `${this.flowId()}-${String(nodeId)}-${String(id())}-${type()}`,
    };
  });

  constructor() {
    this.writeElement();
    // A handle without a node has reported that already.
    if (!this.nodeId) return;
    injectNodeConnections({
      id: this.nodeId,
      handleType: this.handle.type,
      handleId: this.handle.id,
      onConnect: (made) => {
        for (const connection of made) this.connect.emit(connection);
      },
      onDisconnect: (gone) => {
        for (const connection of gone) this.disconnect.emit(connection);
      },
    });
  }

  /** In effects: `host` bindings would run the view of the node when a connection comes and goes. */
  private writeElement(): void {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const renderer = inject(Renderer2);
    let written: readonly string[] = [];
    effect(() => {
      const next = this.classes();
      for (const name of written) if (!next.includes(name)) renderer.removeClass(element, name);
      for (const name of next) if (!written.includes(name)) renderer.addClass(element, name);
      written = next;
    });
    effect(() => {
      for (const [name, value] of Object.entries(this.attributes())) {
        if (value === null) renderer.removeAttribute(element, name);
        else renderer.setAttribute(element, name, value);
      }
    });
  }
}
