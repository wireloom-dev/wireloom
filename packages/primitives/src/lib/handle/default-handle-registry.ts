import { afterRenderEffect, signal, untracked } from '@angular/core';
import type { HandleRef } from '@wireloom/kernel';
import { FlowDiagnostics, FlowMeasurer, HandleRegistry } from '../contracts';
import type { HandleDescriptor, Unregister } from '../types';
import { Cell } from '../utils/cell';
import { injectLazy } from '../utils/inject-lazy';

/** Set by Angular: `false` in a production build, where everything behind it is left out. */
declare const ngDevMode: unknown;

const NONE: readonly HandleDescriptor[] = [];

const isSame = (a: Pick<HandleDescriptor, 'type' | 'id'>, b: Pick<HandleDescriptor, 'type' | 'id'>): boolean =>
  a.type === b.type && a.id === b.id;

/**
 * The handles of one node, without a map: few nodes have more than a handful. It exists as long as the node has a
 * handle.
 */
class NodeHandles {
  private all: readonly HandleDescriptor[] = NONE;
  /** The ones that count: the last of a type and an id, in the place of the first. The others are back when it goes. */
  private readonly shown = new Cell(NONE);

  list(): readonly HandleDescriptor[] {
    return this.shown.get();
  }

  get(handle: Pick<HandleDescriptor, 'type' | 'id'>): HandleDescriptor | undefined {
    return this.list().find((other) => isSame(other, handle));
  }

  add(handle: HandleDescriptor): void {
    // Not a spread, which makes room for more: most nodes have one or two.
    this.write(this.all.concat(handle));
  }

  /** @returns whether the handle was there */
  remove(handle: HandleDescriptor): boolean {
    const after = this.all.filter((other) => other !== handle);
    if (after.length === this.all.length) return false;
    this.write(after);
    return true;
  }

  isEmpty(): boolean {
    return this.all.length === 0;
  }

  isDoubled(handle: HandleDescriptor): boolean {
    return this.all.some((other) => other !== handle && isSame(other, handle));
  }

  private write(all: readonly HandleDescriptor[]): void {
    this.all = all;
    const shown: HandleDescriptor[] = [];
    for (const handle of all) {
      const at = shown.findIndex((other) => isSame(other, handle));
      shown[at < 0 ? shown.length : at] = handle;
    }
    this.shown.set(shown.length < all.length ? shown : all);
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
    return this.handlesIn(nodeId)?.get({ type, id: handleId });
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
