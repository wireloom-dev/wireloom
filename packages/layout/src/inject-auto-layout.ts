import {
  DOCUMENT,
  DestroyRef,
  ErrorHandler,
  Injector,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  type Signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { Dimensions, Node, XYPosition } from '@wireloom/kernel';
import { injectFlowRuntime } from '@wireloom/primitives';
import { arrange, type FlowLayoutNode, type LayoutMemory, type Placement } from './arrange';
import type { AutoLayout, AutoLayoutOptions, AutoLayoutRunOptions, LayoutPadding } from './auto-layout-options';
import { Journey, type Destination } from './journey';
import type { LayoutDirection, LayoutEdge, LayoutEngine } from './layout-engine';

type Settings = Required<Omit<AutoLayoutOptions, 'auto' | 'padding'>> & { readonly padding: LayoutPadding };

/** The sides where edges leave a node and where they arrive. */
const SIDES = {
  TB: ['bottom', 'top'],
  LR: ['right', 'left'],
  BT: ['top', 'bottom'],
  RL: ['left', 'right'],
} as const satisfies Record<LayoutDirection, readonly [string, string]>;

/** From this many nodes on, collecting them and giving them to the engine each get a frame of their own. */
const MANY = 1000;

function settingsOf({ padding = 20, ...options }: AutoLayoutOptions): Settings {
  return {
    direction: 'TB',
    nodeSpacing: 50,
    layerSpacing: 50,
    duration: 300,
    turnHandles: false,
    fixed: ({ draggable }) => draggable === false,
    ...options,
    padding: typeof padding === 'number' ? { top: padding, right: padding, bottom: padding, left: padding } : padding,
  };
}

/** Resolves when a layout is taken back. */
const aborted = (signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    signal.addEventListener('abort', () => {
      resolve();
    });
  });

/** A text for each element, which changes when the layout does. Moving a node or selecting an edge changes none. */
class Outlines {
  private known = new Map<string, Signal<string | null>>();

  constructor(private readonly describe: (id: string) => readonly unknown[] | null) {}

  read(ids: readonly string[]): string {
    const next = new Map<string, Signal<string | null>>();
    const texts: string[] = [];
    for (const id of ids) {
      const outline =
        this.known.get(id) ??
        computed(() => {
          const description = this.describe(id);
          return description && JSON.stringify([id, ...description]);
        });
      next.set(id, outline);
      const text = outline();
      if (text !== null) texts.push(text);
    }
    this.known = next;
    return texts.join();
  }
}

class DefaultAutoLayout implements AutoLayout {
  private readonly runtime = injectFlowRuntime();
  private readonly injector = inject(Injector);
  private readonly errors = inject(ErrorHandler);
  private readonly inBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly view = inject(DOCUMENT).defaultView;
  private readonly journey = new Journey(this.runtime);

  /** The layout that is computed. */
  private computing: AbortController | undefined;
  private memory: LayoutMemory = new Map();
  private remembered: LayoutEngine | undefined;
  private readonly engines = new Set<LayoutEngine>();
  private readonly active = signal(0);

  /** Whether there is nothing to measure any more. */
  private readonly measured = computed(
    () => this.runtime.nodes.ids().length === 0 || this.runtime.nodes.nodesInitialized(),
  );

  private readonly nodeOutlines = new Outlines((id) => {
    const { nodes } = this.runtime;
    const node = nodes.node(id);
    if (!node || node.hidden) return null;
    // The size of a parent is a result.
    const size = nodes.children(id).length > 0 ? undefined : nodes.measured(id);
    return [node.parentId, size?.width, size?.height];
  });
  private readonly edgeOutlines = new Outlines((id) => {
    const edge = this.runtime.edges.edge(id);
    return edge && !edge.hidden ? [edge.source, edge.target] : null;
  });
  private readonly outline = computed(
    () => `${this.nodeOutlines.read(this.runtime.nodes.ids())} ${this.edgeOutlines.read(this.runtime.edges.ids())}`,
  );

  readonly running = computed(() => this.active() > 0);

  constructor(private readonly options: () => AutoLayoutOptions) {
    inject(DestroyRef).onDestroy(() => {
      this.computing?.abort();
      this.journey.destroy();
      for (const engine of this.engines) engine.release?.();
    });
    if (this.inBrowser) this.follow();
  }

  run(options: AutoLayoutRunOptions = {}): Promise<boolean> {
    return untracked(() => this.start(options));
  }

  cancel(): void {
    untracked(() => {
      this.computing?.abort();
      this.journey.cancel();
    });
  }

  private async start({ restart = false, ...changed }: AutoLayoutRunOptions): Promise<boolean> {
    if (!this.inBrowser) return false;
    this.computing?.abort();
    const computing = (this.computing = new AbortController());
    this.active.update((count) => count + 1);
    try {
      return await this.layOut({ ...this.options(), ...changed }, restart, computing.signal);
    } catch (error) {
      if (computing.signal.aborted) return false;
      throw error;
    } finally {
      this.active.update((count) => count - 1);
    }
  }

  private async layOut(options: AutoLayoutOptions, restart: boolean, abort: AbortSignal): Promise<boolean> {
    const settings = settingsOf(options);
    const { engine, direction, nodeSpacing, layerSpacing, padding } = settings;
    const stop = aborted(abort);
    const isTakenBack = (): boolean => abort.aborted;
    await Promise.race([this.untilRendered(abort).then(() => this.untilMeasured(abort)), stop]);
    if (isTakenBack()) return false;

    const nodes = this.nodesToLayOut();
    if (nodes.size === 0) return true;
    this.engines.add(engine);
    if (restart || engine !== this.remembered) this.memory = new Map();
    this.remembered = engine;
    const before = new Map(
      [...nodes].map(([id, node]) => [id, { node, destination: this.journey.destination(id) }] as const),
    );
    const graph = {
      nodes: Array.from(nodes.values(), (node) => this.toLayoutNode(node, settings)),
      edges: this.edgesToLayOut(nodes),
      direction,
      nodeSpacing,
      layerSpacing,
    };
    if (nodes.size >= MANY) {
      await Promise.race([this.nextFrame(abort), stop]);
      if (isTakenBack()) return false;
    }
    const result = await Promise.race([arrange(graph, { engine, padding, memory: this.memory, signal: abort }), stop]);
    if (!result || isTakenBack()) return false;

    this.memory = result.memory;
    const destinations = new Map<string, Destination>();
    for (const [id, placement] of result.placements) {
      const known = before.get(id);
      const node = this.runtime.nodes.node(id);
      if (known && node && this.isUntouched(node, known.node, known.destination)) {
        destinations.set(id, this.destinationOf(node, placement, settings));
      }
    }
    return this.journey.go(destinations, this.wantsLessMotion() ? 0 : settings.duration);
  }

  /** The visible nodes. What is inside a hidden node is left alone with it. */
  private nodesToLayOut(): ReadonlyMap<string, Node> {
    const { nodes } = this.runtime;
    const lost = new Set<string>();
    const lose = (id: string): void => {
      if (lost.has(id)) return;
      lost.add(id);
      nodes.children(id).forEach(lose);
    };
    nodes.hiddenIds().forEach(lose);
    return new Map(nodes.list().flatMap((node) => (lost.has(node.id) ? [] : [[node.id, node]])));
  }

  private edgesToLayOut(nodes: ReadonlyMap<string, Node>): LayoutEdge[] {
    return this.runtime.edges
      .list()
      .flatMap(({ id, source, target, hidden }) =>
        !hidden && nodes.has(source) && nodes.has(target) ? [{ id, source, target }] : [],
      );
  }

  private toLayoutNode(node: Node, { fixed }: Settings): FlowLayoutNode {
    const { width, height } = this.sizeOf(node.id);
    const [left, top] = this.originOf(node);
    const x = node.position.x - width * left;
    const y = node.position.y - height * top;
    return { id: node.id, width, height, x, y, fixed: fixed(node), parentId: node.parentId };
  }

  private sizeOf(id: string): Dimensions {
    return this.runtime.nodes.measured(id) ?? { width: 0, height: 0 };
  }

  private originOf(node: Node): readonly [number, number] {
    return node.origin ?? this.runtime.options.get('nodeOrigin')();
  }

  private destinationOf(node: Node, { x, y, width, height }: Placement, settings: Settings): Destination {
    const size = width !== undefined && height !== undefined ? { width, height } : undefined;
    const { width: w, height: h } = size ?? this.sizeOf(node.id);
    const [left, top] = this.originOf(node);
    const [sourcePosition, targetPosition] = SIDES[settings.direction];
    const turned = node.sourcePosition === sourcePosition && node.targetPosition === targetPosition;
    return {
      position: { x: x + w * left, y: y + h * top },
      ...(size && { size }),
      ...(settings.turnHandles && !turned && { fields: { sourcePosition, targetPosition } }),
    };
  }

  /**
   * Whether a node is where the layout found it, or where an earlier layout has put it since. If not, somebody has
   * moved it while the layout was computed, and it stays where they want it.
   */
  private isUntouched(now: Node, before: Node, destination: XYPosition | undefined): boolean {
    if (now.dragging || now.parentId !== before.parentId) return false;
    const isAt = (at: XYPosition | undefined): boolean => at?.x === now.position.x && at.y === now.position.y;
    return this.journey.destination(now.id) !== undefined || isAt(before.position) || isAt(destination);
  }

  private wantsLessMotion(): boolean {
    // jsdom has no media queries.
    return (this.view as Partial<Window> | null)?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  /** An array the application has just set arrives with the next render. */
  private untilRendered(abort: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      const waiting = afterNextRender(
        {
          read: () => {
            resolve();
          },
        },
        { injector: this.injector },
      );
      abort.addEventListener('abort', () => {
        waiting.destroy();
      });
    });
  }

  private nextFrame(abort: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      const stop = this.runtime.clock.frame(() => {
        resolve();
      });
      abort.addEventListener('abort', stop);
    });
  }

  private untilMeasured(abort: AbortSignal): Promise<void> {
    if (abort.aborted || untracked(this.measured)) return Promise.resolve();
    return new Promise((resolve) => {
      const waiting = effect(
        () => {
          if (!this.measured()) return;
          waiting.destroy();
          resolve();
        },
        { injector: this.injector },
      );
      abort.addEventListener('abort', () => {
        waiting.destroy();
      });
    });
  }

  /** The option `auto`. */
  private follow(): void {
    let done: string | undefined;
    const current = (): string | undefined => {
      const { engine, auto, ...options } = this.options();
      if (!auto) return undefined;
      this.engines.add(engine);
      const place = [...this.engines].indexOf(engine);
      return `${String(place)} ${JSON.stringify(options)} ${this.outline()}`;
    };
    effect(() => {
      // The first nodes may come late, and new ones after all have gone are the first again.
      const next = this.runtime.nodes.ids().length > 0 ? current() : undefined;
      if (next === undefined) done = undefined;
      if (next === undefined || !this.measured() || next === done) return;
      const first = done === undefined;
      done = next;
      this.run(first ? { duration: 0 } : {}).catch((error: unknown) => {
        this.errors.handleError(error);
      });
    });
    // These bring the positions with them.
    const stop = this.runtime.events.on('transaction', ({ meta: { origin } }) => {
      if (origin === 'history' || origin === 'remote') done = untracked(current);
    });
    this.injector.get(DestroyRef).onDestroy(stop);
  }
}

/**
 * Lays out the nodes of a flow with the engine you choose.
 *
 * The nodes travel to their places together. The whole layout is one transaction, so undo takes it back in one
 * step. Children are arranged inside their parent, which gets the size they need. Hidden nodes and fixed ones stay
 * where they are, and so does a node somebody moves while the layout is computed.
 *
 * Call it where the flow can be injected: in a component with `provideFlow()`, in one inside the flow, or in a
 * directive on it. On the server nothing is laid out and no worker starts.
 *
 * @param options - the engine and how to lay out, or a function of signals that returns them
 * @throws when there is no flow around the caller, with the message of error 001
 *
 * @example
 * ```ts
 * const layout = injectAutoLayout({ engine: dagreEngine(), direction: 'LR' });
 * await layout.run();
 * ```
 */
export function injectAutoLayout(options: AutoLayoutOptions | (() => AutoLayoutOptions)): AutoLayout {
  return new DefaultAutoLayout(typeof options === 'function' ? options : () => options);
}
