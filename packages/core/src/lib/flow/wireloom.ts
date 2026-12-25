import {
  Component,
  DestroyRef,
  HostAttributeToken,
  ViewEncapsulation,
  computed,
  inject,
  input,
  type OnChanges,
  type Type,
} from '@angular/core';
import type { ColorMode, Edge, EdgeMarkerType, Node, PanelPosition, StyleDeclarations } from '@wireloom/kernel';
import {
  EdgesState,
  FlowAnnouncer,
  FlowOptions,
  NodesState,
  SelectionState,
  WlFlow,
  WlPortalOutlet,
  injectConnection,
  injectExtensions,
  type ProOptions,
  type WireloomInstance,
} from '@wireloom/primitives';
import { A11yDescriptions } from '../a11y/a11y-descriptions';
import { Attribution } from '../attribution/attribution';
import { injectColorModeClass } from '../color-mode/inject-color-mode';
import { ConnectionLine } from '../connection-line/connection-line';
import { EdgeRenderer } from '../edges/edge-renderer';
import { NodeRenderer } from '../nodes/node-renderer';
import { Pane } from '../pane/pane';
import { NodesSelection } from '../selection/nodes-selection';
import { SelectionBox } from '../selection/selection-box';
import { ConnectionLineRegistry } from '../types/connection-line-registry';
import { EdgeTypeRegistry, NODE_TYPES, NodeTypeRegistry, type EdgeTypes, type NodeTypes } from '../types/type-registry';
import { FlowRenderer } from '../viewport/flow-renderer';
import { FlowViewport } from '../viewport/flow-viewport';

/**
 * A flow made from two arrays: nodes and edges.
 *
 * The options and the outputs are the ones of `wlFlow`; this component adds the arrays, the looks of
 * node and edge types, and the look of upstream.
 *
 * @example
 * ```html
 * <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView (connect)="link($event)">
 *   <wl-background />
 * </wire-loom>
 * ```
 */
@Component({
  selector: 'wire-loom',
  exportAs: 'wireloom',
  imports: [
    A11yDescriptions,
    Attribution,
    ConnectionLine,
    EdgeRenderer,
    FlowRenderer,
    FlowViewport,
    NodeRenderer,
    NodesSelection,
    Pane,
    SelectionBox,
    WlPortalOutlet,
  ],
  templateUrl: './wireloom.html',
  encapsulation: ViewEncapsulation.None,
  hostDirectives: [
    {
      directive: WlFlow,
      inputs: [
        // The arrays also go to the directive, so its outputs know the types of nodes and edges.
        'nodesOf: nodes',
        'edgesOf: edges',
        'viewport',
        'id',
        'controlled',
        'debug',
        'width',
        'height',
        'nodeOrigin',
        'nodeExtent',
        'elevateNodesOnSelect',
        'zIndexMode',
        'onlyRenderVisibleElements',
        'defaultEdgeOptions',
        'elevateEdgesOnSelect',
        'defaultMarkerColor',
        'defaultViewport',
        'minZoom',
        'maxZoom',
        'translateExtent',
        'panOnDrag',
        'panOnScroll',
        'panOnScrollSpeed',
        'panOnScrollMode',
        'zoomOnScroll',
        'zoomOnPinch',
        'zoomOnDoubleClick',
        'preventScrolling',
        'paneDragThreshold',
        'noWheelClass',
        'noPanClass',
        'noDragClass',
        'noKeyClass',
        'nodesDraggable',
        'nodeDragThreshold',
        'snapToGrid',
        'snapGrid',
        'autoPanOnNodeDrag',
        'autoPanSpeed',
        'selectNodesOnDrag',
        'edgesReconnectable',
        'reconnectRadius',
        'nodesConnectable',
        'connectionMode',
        'connectionRadius',
        'connectionDragThreshold',
        'connectOnClick',
        'autoPanOnConnect',
        'connectionLineType',
        'isValidConnection',
        'beforeConnect',
        'beforeReconnect',
        'beforeDelete',
        'elementsSelectable',
        'selectionOnDrag',
        'selectionMode',
        'autoPanOnSelection',
        'deleteKeyCode',
        'selectionKeyCode',
        'multiSelectionKeyCode',
        'panActivationKeyCode',
        'zoomActivationKeyCode',
        'keyScope',
        'nodesFocusable',
        'edgesFocusable',
        'disableKeyboardA11y',
        'ariaLabelConfig',
        'autoPanOnNodeFocus',
        'fitView',
        'fitViewOptions',
      ],
      outputs: [
        'nodesOfChange: nodesChange',
        'edgesOfChange: edgesChange',
        'viewportChange',
        'nodeChanges',
        'edgeChanges',
        'flowError',
        'init',
        'nodesInitialized',
        'move',
        'moveStart',
        'moveEnd',
        'paneScroll',
        'paneClick',
        'paneContextMenu',
        'paneMouseEnter',
        'paneMouseMove',
        'paneMouseLeave',
        'nodeClick',
        'nodeDoubleClick',
        'nodeContextMenu',
        'nodeMouseEnter',
        'nodeMouseMove',
        'nodeMouseLeave',
        'nodeDragStart',
        'nodeDrag',
        'nodeDragStop',
        'selectionDragStart',
        'selectionDrag',
        'selectionDragStop',
        'edgeClick',
        'edgeDoubleClick',
        'edgeContextMenu',
        'edgeMouseEnter',
        'edgeMouseMove',
        'edgeMouseLeave',
        'connect',
        'connectStart',
        'connectEnd',
        'clickConnectStart',
        'clickConnectEnd',
        'reconnect',
        'reconnectStart',
        'reconnectEnd',
        'selectionChange',
        'selectionStart',
        'selectionEnd',
        'selectionContextMenu',
        'selectionClick',
        'nodesDelete',
        'edgesDelete',
        'delete',
      ],
    },
  ],
  providers: [NodeTypeRegistry, EdgeTypeRegistry, ConnectionLineRegistry],
  host: {
    class: 'angular-flow',
    '[class]': 'colorMode()',
    // The static classes take that class away while the element hydrates. A style stays, and it has the colours.
    '[style.color-scheme]': 'colorMode() || null',
    role: 'application',
    '[attr.aria-label]': "named ?? messages()['flow.ariaLabel']",
    'data-testid': 'wl__wrapper',
  },
})
export class Wireloom<N extends Node = Node, E extends Edge = Edge> implements OnChanges {
  private readonly flow = inject<WlFlow<N, E>>(WlFlow);

  /**
   * The nodes. `[(nodes)]` is written after each change; with `[nodes]` alone the flow keeps its own
   * changes until the input changes; with `controlled` it only emits.
   */
  readonly nodes = input<N[]>();

  /** The edges, like `nodes`. */
  readonly edges = input<E[]>();

  /** The first nodes of a flow that keeps its nodes itself. Not read again. */
  readonly defaultNodes = input<N[]>();

  /** The first edges of a flow that keeps its edges itself. Not read again. */
  readonly defaultEdges = input<E[]>();

  /**
   * The component of each node type. `<ng-template wlNodeType="…">` inside the flow does the same.
   *
   * @default `{}`
   */
  readonly nodeTypes = input<NodeTypes>({});

  /**
   * The component of each edge type. `<ng-template wlEdgeType="…">` inside the flow does the same.
   *
   * @default `{}`
   */
  readonly edgeTypes = input<EdgeTypes>({});

  /**
   * The component that draws the line shown while connecting. `<ng-template wlConnectionLine>` inside
   * the flow does the same.
   *
   * @default the built-in line
   */
  readonly connectionLineComponent = input<Type<unknown>>();

  /**
   * The corner of the attribution.
   *
   * @default `'bottom-right'`
   */
  readonly attributionPosition = input<PanelPosition>();

  /**
   * Options of the attribution, as upstream.
   *
   * @default `{}`
   */
  readonly proOptions = input<ProOptions>();

  /**
   * Draws the flow in light or dark colours, whatever the page uses.
   *
   * @default the colour scheme of the page
   */
  readonly forceColorMode = input<ColorMode>();

  /**
   * Styles of the line shown while connecting.
   *
   * @default none
   */
  readonly connectionLineStyle = input<StyleDeclarations>();

  /**
   * Styles of the `svg` element around that line.
   *
   * @default none
   */
  readonly connectionLineContainerStyle = input<StyleDeclarations>();

  /**
   * A class for the line shown while connecting.
   *
   * @default none
   */
  readonly connectionLineClass = input<string>();

  /**
   * The marker at the start of the line shown while connecting.
   *
   * @default none
   */
  readonly connectionLineMarkerStart = input<EdgeMarkerType>();

  /**
   * The marker at the end of the line shown while connecting.
   *
   * @default none
   */
  readonly connectionLineMarkerEnd = input<EdgeMarkerType>();

  private readonly selection = inject(SelectionState);

  /** The name the application has written on the element. */
  protected readonly named = inject(new HostAttributeToken('aria-label'), { optional: true });
  /** The texts of the flow. */
  protected readonly messages = inject(FlowAnnouncer).messages;
  /** The class of the colour mode. */
  protected readonly colorMode = injectColorModeClass();
  /** Whether the user is making a connection. */
  protected readonly connecting = injectConnection((connection) => connection.inProgress);
  /** Whether the user draws a selection rectangle. */
  protected readonly selectionBox = computed(() => this.selection.rect() !== null);
  /** Whether the box around the selected nodes is there. */
  protected readonly nodesSelection = this.selection.boxActive;
  private readonly pro = inject(FlowOptions).get('proOptions');
  /** Whether the attribution is shown. */
  protected readonly attribution = computed(() => !this.pro().hideAttribution);

  private readonly nodeBinding = inject(NodesState).connectArray({
    value: this.nodes,
    initial: this.defaultNodes,
    write: (nodes) => {
      this.flow.nodesOfChange.emit(nodes as N[]);
    },
  });
  private readonly edgeBinding = inject(EdgesState).connectArray({
    value: this.edges,
    initial: this.defaultEdges,
    write: (edges) => {
      this.flow.edgesOfChange.emit(edges as E[]);
    },
  });

  /** The flow instance, for a template: `#flow="wireloom"`, then `flow.instance.fitView()`. */
  get instance(): WireloomInstance<N, E> {
    return this.flow.instance;
  }

  constructor() {
    const provided = injectExtensions(NODE_TYPES);
    inject(NodeTypeRegistry).connect(computed(() => Object.assign({}, ...provided, this.nodeTypes()) as NodeTypes));
    inject(EdgeTypeRegistry).connect(this.edgeTypes);
    inject(ConnectionLineRegistry).connect(this.connectionLineComponent);
    const destroyRef = inject(DestroyRef);
    // The component has an input for each option that is only about looks, by the same name.
    destroyRef.onDestroy(inject(FlowOptions).connect(this));
    destroyRef.onDestroy(() => {
      this.nodeBinding.destroy();
      this.edgeBinding.destroy();
    });
  }

  /** Hands over new arrays before the nodes and edges are rendered. */
  ngOnChanges(): void {
    this.nodeBinding.sync();
    this.edgeBinding.sync();
  }
}
