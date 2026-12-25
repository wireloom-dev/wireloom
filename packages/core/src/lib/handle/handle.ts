import {
  Component,
  ElementRef,
  Injector,
  OutputEmitterRef,
  Renderer2,
  ViewEncapsulation,
  computed,
  inject,
  output,
  runInInjectionContext,
  untracked,
  type OutputRefSubscription,
  type Signal,
} from '@angular/core';
import type { Connection, HandleType, Position } from '@wireloom/kernel';
import {
  FlowOptions,
  FlowWriter,
  NODE_ID,
  WlHandle,
  injectNodeConnections,
  shallowEqual,
  type HandleConnection,
} from '@wireloom/primitives';
import { createClassWriter, type AttributeValues } from './attribute-writer';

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

  private readonly injector = inject(Injector);
  private follows = false;

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const renderer = inject(Renderer2);
    const writeClasses = createClassWriter(element);
    const settings = settingsOf(inject(FlowOptions));
    let written: HandleLook | undefined;
    // Not `host` bindings, which would run the view of the node when a connection comes and goes.
    this.handle.alsoWrite((connection) => {
      const { handle } = this;
      const { flowId, classLists } = settings();
      const look = {
        flowId,
        nodeId: this.nodeId?.() ?? null,
        id: handle.id(),
        type: handle.type(),
        position: handle.position(),
      };
      writeClasses(classLists(look, handle, connection));
      // Not the attributes themselves: that is one long string for each handle.
      if (written && shallowEqual(written, look)) return;
      written = look;
      const { nodeId, id, type, position } = look;
      const attributes: AttributeValues = {
        'data-handleid': id,
        'data-nodeid': nodeId,
        'data-handlepos': position,
        'data-id': `${flowId}-${String(nodeId)}-${String(id)}-${type}`,
      };
      for (const [name, value] of Object.entries(attributes)) {
        if (value === null) renderer.removeAttribute(element, name);
        else renderer.setAttribute(element, name, value);
      }
    });

    // A handle without a node has reported that already.
    if (!this.nodeId) return;
    onListen(this.connect, this.follow);
    onListen(this.disconnect, this.follow);
  }

  /** Reports the edges that come and go, from the first listener on: following them costs a computed and an effect. */
  private readonly follow = (): void => {
    const { nodeId } = this;
    if (this.follows || !nodeId) return;
    this.follows = true;
    // Somebody may listen from inside an effect, where no other can be made.
    untracked(() => {
      runInInjectionContext(this.injector, () => {
        this.followConnections(nodeId);
      });
    });
  };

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

/** What the attributes of a handle are made of. */
interface HandleLook {
  readonly flowId: string;
  readonly nodeId: string | null;
  readonly id: string | null;
  readonly type: HandleType;
  readonly position: Position;
}

interface HandleSettings {
  readonly flowId: string;
  /** The classes of a handle. Handles that look the same have the same list, so a flow with thousands has a few. */
  readonly classLists: (look: HandleLook, handle: WlHandle, connection: HandleConnection) => readonly string[];
}

const known = new WeakMap<FlowOptions, Signal<HandleSettings>>();

/** What all handles of a flow write: one signal for all of them. For an injection context. */
function settingsOf(options: FlowOptions): Signal<HandleSettings> {
  let settings = known.get(options);
  if (!settings) {
    settings = computed(() => ({
      flowId: options.get('id')(),
      classLists: createClassLists(options.get('noPanClass')().split(/\s+/).filter(Boolean)),
    }));
    known.set(options, settings);
    inject(FlowWriter).follow('handle', settings);
  }
  return settings;
}

function createClassLists(noPanClasses: readonly string[]): HandleSettings['classLists'] {
  const lists = new Map<string, readonly string[]>();
  return ({ type, position }, { connectable, connectableStart, connectableEnd }, connection) => {
    const names = [`angular-flow__handle-${position}`, ...noPanClasses, type];
    if (connectable()) names.push('connectable');
    if (connectableStart()) names.push('connectablestart');
    if (connectableEnd()) names.push('connectableend');
    if (connection.clickConnecting) names.push('clickconnecting');
    if (connection.connectingFrom) names.push('connectingfrom');
    if (connection.connectingTo) names.push('connectingto');
    if (connection.valid) names.push('valid');
    if (connection.connectionIndicator) names.push('connectionindicator');
    const key = names.join(' ');
    const list = lists.get(key) ?? names;
    lists.set(key, list);
    return list;
  };
}

/** An output that wants to know when it gets a listener. */
type Watched<T> = OutputEmitterRef<T> & { readonly start: () => void };

/** Runs something when an output gets a listener. Most handles have none, so all of them share the function for it. */
function onListen<T>(output: OutputEmitterRef<T>, start: () => void): void {
  Object.assign(output, { start, subscribe });
}

function subscribe<T>(this: Watched<T>, listener: (value: T) => void): OutputRefSubscription {
  this.start();
  return OutputEmitterRef.prototype.subscribe.call(this, listener);
}
