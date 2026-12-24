import { afterRenderEffect, computed, signal, untracked, type Signal } from '@angular/core';
import type { HandleRef } from '@wireloom/kernel';
import { FlowDiagnostics, FlowMeasurer, HandleRegistry } from '../contracts';
import type { HandleDescriptor, Unregister } from '../types';
import { injectLazy } from '../utils/inject-lazy';

/** Set by Angular: `false` in a production build, where everything behind it is left out. */
declare const ngDevMode: unknown;

const NONE: readonly HandleDescriptor[] = [];

/** The type has no space, so a handle without an id and one with any id differ. */
const keyOf = ({ type, id }: Pick<HandleDescriptor, 'type' | 'id'>): string => (id === null ? type : `${type} ${id}`);

/** The handles of one node. It exists as long as the node has a handle. */
class NodeHandles {
  /** By type and id. The last one of a list counts; the others are back when it goes. */
  private readonly entries = new Map<string, HandleDescriptor[]>();
  private readonly version = signal(0);

  readonly list: Signal<readonly HandleDescriptor[]> = computed(() => {
    this.version();
    return [...this.entries.values()].flatMap((same) => same.slice(-1));
  });

  get(key: string): HandleDescriptor | undefined {
    this.version();
    return this.entries.get(key)?.at(-1);
  }

  add(handle: HandleDescriptor): void {
    const key = keyOf(handle);
    this.entries.set(key, [...(this.entries.get(key) ?? []), handle]);
    this.changed();
  }

  /** @returns whether the handle was there */
  remove(handle: HandleDescriptor): boolean {
    const key = keyOf(handle);
    const before = this.entries.get(key) ?? [];
    const after = before.filter((other) => other !== handle);
    if (after.length === before.length) return false;
    if (after.length > 0) this.entries.set(key, after);
    else this.entries.delete(key);
    this.changed();
    return true;
  }

  isEmpty(): boolean {
    return this.entries.size === 0;
  }

  isDoubled(handle: HandleDescriptor): boolean {
    return (this.entries.get(keyOf(handle))?.length ?? 0) > 1;
  }

  private changed(): void {
    this.version.update((version) => version + 1);
  }
}

/** The handles by node, with one signal per node that has any. */
export class DefaultHandleRegistry extends HandleRegistry {
  private readonly measurer = injectLazy(FlowMeasurer);
  private readonly diagnostics = injectLazy(FlowDiagnostics);

  private readonly nodes = new Map<string, NodeHandles>();
  /** Counts the nodes that got their first handle. Only a question about a node without one follows it. */
  private readonly arrivals = signal(0);

  /** The nodes that have lost a handle since the last render. */
  private readonly reduced = new Set<string>();
  /** The handles that took the place of another one since the last render. */
  private readonly doubled = new Set<HandleDescriptor>();
  /** Counts what has to be looked at after the render. */
  private readonly concerns = signal(0);

  constructor() {
    super();
    // One for the flow. A hook of its own for each change could not be made while the application ends.
    afterRenderEffect({
      read: () => {
        this.concerns();
        untracked(() => {
          this.reportDoubled();
          this.measureReduced();
        });
      },
    });
  }

  override register(handle: HandleDescriptor): Unregister {
    const { nodeId } = handle;
    let node = this.nodes.get(nodeId);
    if (!node) {
      node = new NodeHandles();
      this.nodes.set(nodeId, node);
      this.arrivals.update((count) => count + 1);
    }
    node.add(handle);
    if (ngDevMode && node.isDoubled(handle)) {
      this.doubled.add(handle);
      this.concerns.update((count) => count + 1);
    }
    this.measurer().request([nodeId]);
    return () => {
      this.unregister(handle);
    };
  }

  override handle({ nodeId, handleId, type }: HandleRef): HandleDescriptor | undefined {
    return this.handlesIn(nodeId)?.get(keyOf({ type, id: handleId }));
  }

  override handlesOf(nodeId: string): readonly HandleDescriptor[] {
    return this.handlesIn(nodeId)?.list() ?? NONE;
  }

  private handlesIn(nodeId: string): NodeHandles | undefined {
    const node = this.nodes.get(nodeId);
    if (!node) this.arrivals();
    return node;
  }

  private unregister(handle: HandleDescriptor): void {
    const node = this.nodes.get(handle.nodeId);
    if (!node?.remove(handle)) return;
    if (node.isEmpty()) this.nodes.delete(handle.nodeId);
    this.doubled.delete(handle);
    this.reduced.add(handle.nodeId);
    this.concerns.update((count) => count + 1);
  }

  /**
   * Has the nodes measured that lost a handle, right after this render and not in the next frame: no frame
   * shows an edge at a handle that is gone. A node that went with its handles is not measured.
   */
  private measureReduced(): void {
    if (this.reduced.size === 0) return;
    this.measurer().request([...this.reduced]);
    this.reduced.clear();
    this.measurer().flush();
  }

  /** Two handles that swap their ids are doubled for a moment, so this is asked after the render. */
  private reportDoubled(): void {
    for (const handle of this.doubled) {
      const { nodeId, type, id } = handle;
      if (!this.nodes.get(nodeId)?.isDoubled(handle)) continue;
      const name = id === null ? `${type} handles without an id` : `${type} handles with the id "${id}"`;
      this.diagnostics().report(
        'duplicate-handle',
        `Node "${nodeId}" has several ${name}. Edges can only find the last one; give each its own id.`,
      );
    }
    this.doubled.clear();
  }
}
