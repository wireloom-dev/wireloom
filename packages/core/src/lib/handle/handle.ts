import {
  Component,
  ElementRef,
  Injector,
  Renderer2,
  ViewEncapsulation,
  computed,
  inject,
  output,
  runInInjectionContext,
  untracked,
  type OutputEmitterRef,
  type Signal,
} from '@angular/core';
import type { Connection, HandleType, Position } from '@wireloom/kernel';
import {
  FlowOptions,
  FlowWriter,
  NODE_ID,
  WlHandle,
  injectNodeConnections,
  type HandleConnection,
} from '@wireloom/primitives';
import { createAttributeWriter } from './attribute-writer';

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

  /** An edge was connected to this handle. The edges it starts with are not reported. */
  readonly connect = output<Connection>();

  /** An edge was removed from this handle. */
  readonly disconnect = output<Connection>();

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const write = createAttributeWriter(element, inject(Renderer2));
    const settings = settingsOf(inject(FlowOptions));
    // Not `host` bindings, which would run the view of the node when a connection comes and goes.
    this.handle.alsoWrite((connection) => {
      const type = this.handle.type();
      const id = this.handle.id();
      const position = this.handle.position();
      const nodeId = this.nodeId?.() ?? null;
      const { flowId, noPanClasses } = settings();
      const classes = this.classes(type, position, noPanClasses, connection);
      write(classes, {
        'data-handleid': id,
        'data-nodeid': nodeId,
        'data-handlepos': position,
        'data-id': `${flowId}-${String(nodeId)}-${String(id)}-${type}`,
      });
    });

    // A handle without a node has reported that already.
    if (!this.nodeId) return;
    const { nodeId } = this;
    const injector = inject(Injector);
    let follows = false;
    const follow = (): void => {
      if (follows) return;
      follows = true;
      // Somebody may listen from inside an effect, where no other can be made.
      untracked(() => {
        runInInjectionContext(injector, () => {
          this.followConnections(nodeId);
        });
      });
    };
    onListen(this.connect, follow);
    onListen(this.disconnect, follow);
  }

  private classes(
    type: HandleType,
    position: Position,
    noPanClasses: readonly string[],
    { connectingFrom, connectingTo, valid, clickConnecting, connectionIndicator }: HandleConnection,
  ): string[] {
    const { connectable, connectableStart, connectableEnd } = this.handle;
    const names = [`angular-flow__handle-${position}`, ...noPanClasses, type];
    if (connectable()) names.push('connectable');
    if (connectableStart()) names.push('connectablestart');
    if (connectableEnd()) names.push('connectableend');
    if (clickConnecting) names.push('clickconnecting');
    if (connectingFrom) names.push('connectingfrom');
    if (connectingTo) names.push('connectingto');
    if (valid) names.push('valid');
    if (connectionIndicator) names.push('connectionindicator');
    return names;
  }

  private followConnections(nodeId: Signal<string>): void {
    injectNodeConnections({
      id: nodeId,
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
}

interface HandleSettings {
  readonly flowId: string;
  readonly noPanClasses: readonly string[];
}

const known = new WeakMap<FlowOptions, Signal<HandleSettings>>();

/** What all handles of a flow write: one signal for all of them. For an injection context. */
function settingsOf(options: FlowOptions): Signal<HandleSettings> {
  let settings = known.get(options);
  if (!settings) {
    settings = computed(() => ({
      flowId: options.get('id')(),
      noPanClasses: options.get('noPanClass')().split(/\s+/).filter(Boolean),
    }));
    known.set(options, settings);
    inject(FlowWriter).follow('handle', settings);
  }
  return settings;
}

/**
 * Runs something when an output gets a listener. Most handles have none, and following the edges of each would
 * cost a computed and an effect per handle.
 */
function onListen<T>(output: OutputEmitterRef<T>, start: () => void): void {
  const subscribe = output.subscribe.bind(output);
  output.subscribe = (listener) => {
    start();
    return subscribe(listener);
  };
}
