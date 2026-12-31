import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  ErrorHandler,
  Injector,
  ViewEncapsulation,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  untracked,
  viewChild,
  type TemplateRef,
} from '@angular/core';
import {
  Handle,
  WlNodeType,
  Wireloom,
  type EdgeTypes,
  type FlowSelection,
  type MoveEvent,
  type NodeTypes,
} from '@wireloom/core';
import type { AgentAccess, AriaLabelConfig, Connection, Dimensions, Edge, Node, XYPosition } from '@wireloom/kernel';
import {
  defaultLimits,
  readGraph,
  readSelection,
  type AgentGraph,
  type AgentGraphInput,
  type AgentGraphLimits,
} from './agent-graph';
import { connectAction, moveAction, type FlowAction, type FlowActionName } from './flow-actions';
import { guessSize, isSameSet, nextEdges, nextNodes, slotType, type FlowState } from './flow-state';
import { FlowWatch, type MovedNodes } from './flow-watch';
import {
  layeredLayout,
  settle,
  type FlowLayoutGraph,
  type FlowDirection,
  type FlowLayoutEngine,
} from './layered-layout';
import { isSame } from './plain';

/** What the application decides about the flows of agents. */
export interface FlowSettings {
  /** The node types an agent may use, with what draws them. */
  readonly nodeTypes?: NodeTypes;
  /** The edge types an agent may use besides the built-in ones, with what draws them. */
  readonly edgeTypes?: EdgeTypes;
  /**
   * How much an agent may say about how nodes and edges look. `full` is any CSS with addresses, class names, HTML
   * attributes and what a person may do with an element, but no code. Use it only when you trust everything the agent
   * reads.
   *
   * @default 'safe'
   */
  readonly access?: AgentAccess;
  /** How much an agent may send. */
  readonly limits?: AgentGraphLimits;
  /**
   * What lays out the nodes an agent gives no place, such as an engine of `@wireloom/layout`.
   *
   * @default a small layered layout
   */
  readonly layout?: FlowLayoutEngine;
  /** The texts for assistive technology, in the language of your application. */
  readonly ariaLabelConfig?: Partial<AriaLabelConfig>;
}

/** Something the agent has to know about what it sent. */
export interface FlowProblem {
  readonly code: 'refused' | 'dropped';
  readonly message: string;
}

const spacing = { nodeSpacing: 40, layerSpacing: 60 };
/** How much a node may grow before the layout is done again. A label with one more line does not move the others. */
const slack = spacing.nodeSpacing / 2;
/** How long the user has to keep still before an agent is told of what comes in small steps. */
const quiet = 300;
/** How long a problem has to last. While an answer streams in, an edge is often there before its node. */
const patience = 1000;

/** The texts of the kit, without the key that deletes. */
const spoken: Partial<AriaLabelConfig> = {
  'node.a11yDescription.keyboardDisabled': 'Press enter or space to select a node, and escape to cancel.',
  'node.a11yDescription.default':
    'Press enter or space to select a node. You can then use the arrow keys to move the node around. Press escape to cancel.',
  'edge.a11yDescription.default': 'Press enter or space to select an edge, and escape to cancel.',
};

const directions: readonly unknown[] = ['TB', 'LR', 'BT', 'RL'] satisfies FlowDirection[];

/**
 * A flow as an agent describes it. It knows nothing of a renderer: what the agent sent comes in as it is, and what the
 * user does goes out as plain values.
 */
@Component({
  selector: 'wl-a2ui-flow',
  imports: [FlowWatch, Handle, NgTemplateOutlet, Wireloom, WlNodeType],
  template: `
    @if (graph().refused; as refused) {
      <p class="wl-a2ui-flow__refused" role="status">{{ refused }}</p>
    } @else {
      <wire-loom
        wlA2uiWatch
        [(nodes)]="flowNodes"
        [(edges)]="flowEdges"
        [nodeTypes]="settings().nodeTypes ?? {}"
        [edgeTypes]="settings().edgeTypes ?? {}"
        [fitView]="fitView()"
        [fitViewOptions]="fitOptions"
        [minZoom]="0.1"
        [zoomOnScroll]="false"
        [preventScrolling]="false"
        [nodesDraggable]="interactive()"
        [elementsSelectable]="interactive()"
        [nodesConnectable]="interactive() && asked().has('connect')"
        [edgesReconnectable]="false"
        [deleteKeyCode]="null"
        [ariaLabelConfig]="labels()"
        (nodeClick)="tell({ name: 'nodeClick', context: { nodeId: $event.node.id } })"
        (connect)="connected($event)"
        (selectionChange)="chosen($event)"
        (moved)="moved($event)"
        (moveStart)="looked($event)"
      >
        <ng-template [wlNodeType]="slotType" let-node>
          <wl-handle type="target" [position]="node.targetPosition ?? 'top'" />
          <ng-container
            [ngTemplateOutlet]="content() ?? null"
            [ngTemplateOutletContext]="{ $implicit: node.data['slot'], label: node.data['label'] }"
          />
          <wl-handle type="source" [position]="node.sourcePosition ?? 'bottom'" />
        </ng-template>
      </wire-loom>
    }
  `,
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: block; width: 100%; height: var(--wl-a2ui-flow-height, 400px)' },
})
export class A2uiFlow {
  private readonly injector = inject(Injector);
  private readonly errors = inject(ErrorHandler);

  /** The nodes, as the agent sent them. */
  readonly nodes = input<unknown>();
  /** The edges, as the agent sent them. */
  readonly edges = input<unknown>();
  /** Places by node id, as the agent sent them. */
  readonly positions = input<unknown>();
  /** The ids of the selected nodes, as the agent sent them. */
  readonly selected = input<unknown>();
  /** Which way the edges point, as the agent sent it. */
  readonly direction = input<unknown>();
  /** Whether the whole diagram is brought into view. */
  readonly fitView = input(true);
  /** Whether the user can move, select and connect. */
  readonly interactive = input(true);
  /** What the agent wants to hear of. */
  readonly asked = input<ReadonlySet<FlowActionName>>(new Set());
  /** What the application decides. */
  readonly settings = input<FlowSettings>({});
  /** Draws the component of the surface whose id is the context. It gets the label for want of the component. */
  readonly content = input<TemplateRef<{ $implicit: unknown; label: unknown }>>();

  /** The places after the user has moved something, those the agent has sent among them. */
  readonly positionsChange = output<Record<string, XYPosition>>();
  /** The ids of the nodes the user has selected. */
  readonly selectedChange = output<readonly string[]>();
  /** The user did something the agent asked for. */
  readonly action = output<FlowAction>();
  /** The agent sent something that cannot be shown. */
  readonly problem = output<FlowProblem>();

  protected readonly slotType = slotType;
  protected readonly labels = computed(() => ({ ...spoken, ...this.settings().ariaLabelConfig }));
  protected readonly fitOptions = { maxZoom: 1 };
  private readonly flow = viewChild(Wireloom);
  private readonly watch = viewChild(FlowWatch);

  /** What the agent sent, checked. What says the same is the same object as before. */
  protected readonly graph = linkedSignal<AgentGraphInput & { settings: FlowSettings }, AgentGraph>({
    source: () => ({
      nodes: this.nodes(),
      edges: this.edges(),
      positions: this.positions(),
      settings: this.settings(),
    }),
    computation: ({ settings: { access, nodeTypes = {}, edgeTypes = {}, limits }, ...sent }, before) =>
      readGraph(
        sent,
        {
          nodeTypes: Object.keys(nodeTypes),
          edgeTypes: Object.keys(edgeTypes),
          limits: { ...defaultLimits, ...limits },
          access,
        },
        before?.value,
      ),
  }).asReadonly();
  private readonly way = computed(() =>
    directions.includes(this.direction()) ? (this.direction() as FlowDirection) : 'TB',
  );
  private readonly chosenByAgent = computed(() => readSelection(this.selected()), {
    equal: (a, b) => a === b || (a !== undefined && isSameSet(a, b)),
  });

  /** Where the user has put nodes, until the agent gives them another place. */
  private readonly movedTo = linkedSignal<AgentGraph, ReadonlyMap<string, XYPosition>>({
    source: this.graph,
    computation: (graph, before) => {
      const kept = [...(before?.value ?? [])].filter(([id]) => {
        const node = graph.nodes.get(id);
        return node && isSame(node.position, before?.source.nodes.get(id)?.position);
      });
      return new Map(kept);
    },
  });

  /** Where the layout has put the nodes. A new one gets a first place at once, on the server as well. */
  private readonly laidOut = linkedSignal<AgentGraph, ReadonlyMap<string, XYPosition>>({
    source: this.graph,
    computation: (graph, before) => {
      const places = before?.value ?? new Map<string, XYPosition>();
      const given = untracked(this.movedTo);
      const isNew = [...graph.nodes].some(([id, { position }]) => !position && !given.has(id) && !places.has(id));
      if (!isNew) return places;
      const known = new Map([...places, ...given]);
      const problem = this.toEngine(graph, known, (id) => known.has(id), Boolean(before));
      return new Map([...places, ...settle(problem, layeredLayout.layout(problem))]);
    },
  });

  private readonly state = computed((): FlowState => {
    const graph = this.graph();
    const [laidOut, movedTo] = [this.laidOut(), this.movedTo()];
    const places = new Map<string, XYPosition>();
    for (const [id, { position }] of graph.nodes) {
      places.set(id, movedTo.get(id) ?? position ?? laidOut.get(id) ?? { x: 0, y: 0 });
    }
    return { graph, direction: this.way(), places, selected: this.chosenByAgent() };
  });
  /** The nodes of the flow. The flow writes them, and the next word of the agent goes on from there. */
  protected readonly flowNodes = linkedSignal<FlowState, Node[]>({
    source: this.state,
    computation: (state, before) =>
      nextNodes(state, before && { state: before.source, elements: before.value }) as Node[],
  });
  /** The edges of the flow. */
  protected readonly flowEdges = linkedSignal<FlowState, Edge[]>({
    source: this.state,
    computation: (state, before) =>
      nextEdges(state, before && { state: before.source, elements: before.value }) as Edge[],
  });

  /** What a layout hangs on besides sizes: a label or a colour does not move anything. */
  private readonly structure = computed(
    () => {
      const { nodes, edges } = this.graph();
      return {
        nodes: [...nodes.keys()],
        edges: [...edges.values()].map(({ source, target }) => [source, target]),
        direction: this.way(),
      };
    },
    { equal: isSame },
  );
  /** The sizes of the nodes, once the browser has measured all of them. */
  private readonly sizes = computed(
    () => {
      const sizes: Record<string, Dimensions> = {};
      for (const { id, measured } of this.flowNodes()) {
        if (!measured?.width || !measured.height) return undefined;
        sizes[id] = { width: measured.width, height: measured.height };
      }
      return sizes;
    },
    { equal: isSame },
  );
  /** What the last layout was made for. */
  private done: { readonly structure: unknown; readonly sizes: Readonly<Record<string, Dimensions>> } | undefined;
  private running = new AbortController();
  /** Whether the user looks at a part of their own choice, which nothing takes away. */
  private hasLooked = false;

  /** What the agent was told of the selection, or has said itself. */
  private told: { nodes: ReadonlySet<string>; edges: ReadonlySet<string> } = { nodes: new Set(), edges: new Set() };
  private readonly pending = new Map<string, XYPosition>();

  constructor() {
    effect(() => {
      const [structure, sizes] = [this.structure(), this.sizes()];
      if (!sizes) return;
      const { done } = this;
      const hasGrown = Object.entries(sizes).some(([id, { width, height }]) => {
        const before = done?.sizes[id];
        return before && (width > before.width + slack || height > before.height + slack);
      });
      if (done?.structure === structure && !hasGrown) return;
      this.done = { structure, sizes };
      untracked(() => {
        this.arrange(done !== undefined);
      });
    });
    effect(() => {
      const nodes = this.chosenByAgent();
      if (nodes) this.told = { ...this.told, nodes };
    });
    const trouble = computed(
      (): FlowProblem | undefined => {
        const { refused, dropped } = this.graph();
        if (refused !== undefined) return { code: 'refused', message: refused };
        return dropped === undefined ? undefined : { code: 'dropped', message: dropped };
      },
      { equal: isSame },
    );
    afterRenderEffect((onCleanup) => {
      const problem = trouble();
      const watch = this.watch();
      if (!problem) return;
      if (problem.code === 'refused') this.problem.emit(problem);
      const cancel = watch?.later('problem', patience, () => {
        this.problem.emit(problem);
      });
      onCleanup(() => cancel?.());
    });
    inject(DestroyRef).onDestroy(() => {
      this.running.abort();
    });
  }

  /** Hands on what the user did, when the agent has asked for it. */
  protected tell(action: FlowAction): void {
    if (this.asked().has(action.name)) this.action.emit(action);
  }

  protected connected(connection: Connection): void {
    this.tell(connectAction(connection));
  }

  protected chosen(selection: FlowSelection): void {
    const nodes = new Set(selection.nodes.map(({ id }) => id));
    const edges = new Set(selection.edges.map(({ id }) => id));
    const isKnown = isSameSet(nodes, this.told.nodes);
    // The agent has made this selection itself, or knows of it.
    if (isKnown && isSameSet(edges, this.told.edges)) return;
    this.told = { nodes, edges };
    if (!isKnown) this.selectedChange.emit([...nodes]);
    this.watch()?.later('selection', quiet, () => {
      this.tell({ name: 'selectionChange', context: { nodeIds: [...nodes], edgeIds: [...edges] } });
    });
  }

  protected moved({ places, byKey }: MovedNodes): void {
    for (const [id, place] of places) this.pending.set(id, place);
    const { nodes } = this.graph();
    this.movedTo.update((before) => new Map([...before, ...places]));
    const sent = this.positions();
    const known = [...nodes].filter(([id]) => typeof sent === 'object' && sent !== null && Object.hasOwn(sent, id));
    this.positionsChange.emit(
      Object.fromEntries([
        ...known.flatMap(([id, { position }]) => (position ? [[id, { ...position }] as const] : [])),
        ...[...this.movedTo()].map(([id, place]) => [id, { ...place }] as const),
        ...places,
      ]),
    );
    const tell = (): void => {
      const action = moveAction(this.pending);
      this.pending.clear();
      this.tell(action);
    };
    if (byKey) this.watch()?.later('move', quiet, tell);
    else tell();
  }

  protected looked({ event }: MoveEvent): void {
    if (event) this.hasLooked = true;
  }

  /** What an engine is given. */
  private toEngine(
    { nodes, edges }: AgentGraph,
    places: ReadonlyMap<string, XYPosition>,
    isFixed: (id: string) => boolean,
    incremental: boolean,
    sizes: Readonly<Record<string, Dimensions>> = {},
  ): FlowLayoutGraph {
    return {
      nodes: [...nodes].map(([id, node]) => {
        const at = places.get(id) ?? node.position ?? { x: 0, y: 0 };
        return { id, ...at, ...(sizes[id] ?? guessSize(node)), fixed: node.position !== undefined || isFixed(id) };
      }),
      edges: [...edges.values()].flatMap(({ id, source, target }) =>
        source === target ? [] : [{ id, source, target }],
      ),
      direction: this.way(),
      ...spacing,
      incremental,
    };
  }

  /** Lays out the nodes that nobody has given a place, with the sizes the browser has measured. */
  private arrange(incremental: boolean): void {
    this.running.abort();
    const running = (this.running = new AbortController());
    const { places, graph } = this.state();
    const moved = this.movedTo();
    const problem = this.toEngine(graph, places, (id) => moved.has(id), incremental, this.done?.sizes);
    const finish = (result: ReturnType<typeof settle>): void => {
      if (running.signal.aborted) return;
      this.laidOut.update((before) => new Map([...before, ...result]));
      this.show();
    };
    if (problem.nodes.every(({ fixed }) => fixed)) {
      this.show();
      return;
    }
    const run = async (engine: FlowLayoutEngine): Promise<void> => {
      finish(settle(problem, await engine.layout(problem, running.signal)));
    };
    const { layout } = this.settings();
    if (!layout) finish(settle(problem, layeredLayout.layout(problem)));
    else {
      run(layout).catch((error: unknown) => {
        // The nodes stay where they were put at first.
        if (!running.signal.aborted) this.errors.handleError(error);
      });
    }
  }

  /** Brings all of the diagram into view, unless the user looks at something. */
  private show(): void {
    afterNextRender(
      () => {
        if (this.fitView() && !this.hasLooked) void this.flow()?.instance.fitView(this.fitOptions);
      },
      { injector: this.injector },
    );
  }
}
