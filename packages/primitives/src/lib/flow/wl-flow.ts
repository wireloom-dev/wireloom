import {
  DestroyRef,
  Directive,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  type OutputEmitterRef,
} from '@angular/core';
import type {
  AriaLabelConfig,
  Connection,
  ConnectionLineType,
  ConnectionMode,
  CoordinateExtent,
  DefaultEdgeOptions,
  Edge,
  EdgeChangeset,
  FitViewOptions,
  IsValidConnection,
  KeyCode,
  Node,
  NodeChangeset,
  NodeOrigin,
  PanOnScrollMode,
  SelectionMode,
  SnapGrid,
  Viewport,
  ZIndexMode,
} from '@wireloom/kernel';
import { FlowEvents, FlowMeasurer, FlowOptions, InputPipeline, ViewportState } from '../contracts';
import { FlowScope } from '../scope/flow-scope';
import { provideFlowScope } from '../scope/provide-flow-scope';
import { FLOW_INSTANCE } from '../tokens';
import type {
  BeforeConnect,
  BeforeReconnect,
  BooleanInput,
  ConnectEndEvent,
  ConnectStartEvent,
  EdgeEvent,
  FlowErrorEvent,
  FlowOptionSource,
  FlowOutputName,
  FlowSelection,
  KeyScope,
  MoveEvent,
  NodeDragEvent,
  NodeEvent,
  NumberInput,
  OnBeforeDelete,
  ReconnectEndEvent,
  ReconnectEvent,
  ReconnectStartEvent,
  SelectionDragEvent,
  SelectionEvent,
  WireloomInstance,
} from '../types';
import { toOptionalBoolean, toOptionalNumber } from '../utils/coerce';
import { outputNames } from './output-names';

/**
 * Makes an element a flow. Its nodes and edges are the `wlNode` and `wlEdge` directives inside it.
 *
 * It declares every option and every output once. `<wire-loom>` carries it as a host directive and
 * adds the arrays of nodes and edges.
 *
 * @example
 * ```html
 * <div wlFlow (connect)="link($event)">
 *   <div wlPane></div>
 *   <div wlViewport>…</div>
 * </div>
 * ```
 */
@Directive({
  selector: '[wlFlow]',
  exportAs: 'wlFlow',
  host: { class: 'wl-flow', '[attr.id]': 'id()', '(click)': 'pipeline.replay($event)' },
  providers: [provideFlowScope({ adopt: true })],
})
export class WlFlow<N extends Node = Node, E extends Edge = Edge> {
  private readonly scope = inject(FlowScope);
  /** Hears everything itself but a click from before the hydration, which Angular repeats for its own listeners only. */
  protected readonly pipeline = this.scope.injector.get(InputPipeline);

  /** The viewport. `[(viewport)]` follows it and sets it. */
  readonly viewport = input<Viewport>();

  /** After the viewport changed, for `[(viewport)]`. */
  readonly viewportChange = output<Viewport>();

  /**
   * The array of nodes. `wlFlow` itself never reads it: it is there so that the handler of
   * `(nodeClick)` and the others know the type of a node. `<wire-loom>` offers it as `[(nodes)]`.
   */
  readonly nodesOf = input<N[]>();

  /** After nodes changed. Only a component that keeps an array emits it, as `<wire-loom>` does. */
  readonly nodesOfChange = output<N[]>();

  /** The array of edges, like `nodesOf`. `<wire-loom>` offers it as `[(edges)]`. */
  readonly edgesOf = input<E[]>();

  /** After edges changed, like `nodesOfChange`. */
  readonly edgesOfChange = output<E[]>();

  /**
   * Identifies the flow: marker ids, description ids and the ids of the elements it writes start with it.
   * Give each flow of a page its own when several share a document that is not rendered by one application, or when
   * one of them waits in a `@defer (hydrate …)`: the server counts them in the order of the page, the browser in
   * the order in which they hydrate.
   *
   * @default a number that counts the flows of the application
   */
  readonly id = input<string>();

  /**
   * Whether the application applies every change. The flow then only emits changesets and renders what it
   * is given.
   *
   * @default `false`
   */
  readonly controlled = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * Logs every transaction with its origin, label and changes. Development only.
   *
   * @default `false`
   */
  readonly debug = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * The width of the container in pixels, for the server and the first render.
   *
   * @default measured in the browser
   */
  readonly width = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /**
   * The height of the container in pixels, for the server and the first render.
   *
   * @default measured in the browser
   */
  readonly height = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /**
   * The point of a node its position refers to: `[0, 0]` is the top left corner, `[0.5, 0.5]` the centre.
   *
   * @default `[0, 0]`
   */
  readonly nodeOrigin = input<NodeOrigin>();

  /**
   * The area nodes must stay in.
   *
   * @default infinite
   */
  readonly nodeExtent = input<CoordinateExtent>();

  /**
   * Raises a node above the others while it is selected.
   *
   * @default `true`
   */
  readonly elevateNodesOnSelect = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * How the stacking order of nodes and edges is computed.
   *
   * @default `'basic'`
   */
  readonly zIndexMode = input<ZIndexMode>();

  /**
   * Renders only the nodes and edges inside the visible area.
   *
   * An edge counts as visible when the box around its two nodes is, as in xyflow: an edge that curves out of
   * that box is left out while a part of it could still be seen. A node that has not been measured or is being
   * dragged is always rendered.
   *
   * @default `false`
   */
  readonly onlyRenderVisibleElements = input<boolean | undefined, BooleanInput>(undefined, {
    transform: toOptionalBoolean,
  });

  /**
   * Fields every edge has unless it sets them itself. New edges get them too.
   *
   * @default `{}`
   */
  readonly defaultEdgeOptions = input<DefaultEdgeOptions>();

  /**
   * Raises an edge above the others while it is selected.
   *
   * @default `true`
   */
  readonly elevateEdgesOnSelect = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * The colour of a marker without one. `null` leaves the colour to CSS.
   *
   * @default `'#b1b1b7'`
   */
  readonly defaultMarkerColor = input<string | null>();

  /**
   * The viewport of the first render. Not read again.
   *
   * @default `{ x: 0, y: 0, zoom: 1 }`
   */
  readonly defaultViewport = input<Viewport>();

  /**
   * The smallest zoom a user can reach.
   *
   * @default `0.5`
   */
  readonly minZoom = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /**
   * The largest zoom a user can reach.
   *
   * @default `2`
   */
  readonly maxZoom = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /**
   * The area the viewport must stay in.
   *
   * @default infinite
   */
  readonly translateExtent = input<CoordinateExtent>();

  /**
   * Whether dragging the pane moves the viewport; a list names the mouse buttons that do.
   *
   * @default `true`
   */
  readonly panOnDrag = input<boolean | readonly number[]>();

  /**
   * Whether the wheel moves the viewport instead of zooming.
   *
   * @default `false`
   */
  readonly panOnScroll = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * How far one wheel step moves the viewport.
   *
   * @default `0.5`
   */
  readonly panOnScrollSpeed = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /**
   * The direction the wheel moves the viewport in.
   *
   * @default `'free'`
   */
  readonly panOnScrollMode = input<PanOnScrollMode>();

  /**
   * Whether the wheel zooms.
   *
   * @default `true`
   */
  readonly zoomOnScroll = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * Whether a pinch zooms.
   *
   * @default `true`
   */
  readonly zoomOnPinch = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * Whether a double click on the pane zooms in.
   *
   * @default `true`
   */
  readonly zoomOnDoubleClick = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * Whether the page stays still while the pointer scrolls over the flow.
   *
   * @default `true`
   */
  readonly preventScrolling = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * How many pixels the pointer moves before a press on the pane is a drag and not a click.
   *
   * @default `1`
   */
  readonly paneDragThreshold = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /**
   * The class of an area where the wheel scrolls its content. The directive `wlNoWheel` does the same.
   *
   * @default `'nowheel'`
   */
  readonly noWheelClass = input<string>();

  /**
   * The class of an area that does not move the viewport. The directive `wlNoPan` does the same.
   *
   * @default `'nopan'`
   */
  readonly noPanClass = input<string>();

  /**
   * The class of an area that does not drag its node. The directive `wlNoDrag` does the same.
   *
   * @default `'nodrag'`
   */
  readonly noDragClass = input<string>();

  /**
   * The class of an area whose key presses run no command. The directive `wlNoKey` does the same.
   *
   * @default `'nokey'`
   */
  readonly noKeyClass = input<string>();

  /**
   * Whether nodes can be dragged, unless a node says otherwise.
   *
   * @default `true`
   */
  readonly nodesDraggable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * How many pixels the pointer moves before a press on a node is a drag.
   *
   * @default `1`
   */
  readonly nodeDragThreshold = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /**
   * Whether dragged nodes and new connections snap to the grid.
   *
   * @default `false`
   */
  readonly snapToGrid = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * The size of a cell of the grid.
   *
   * @default `[15, 15]`
   */
  readonly snapGrid = input<SnapGrid>();

  /**
   * Moves the viewport when a node is dragged to the edge of the container.
   *
   * @default `true`
   */
  readonly autoPanOnNodeDrag = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * How fast the viewport moves by itself.
   *
   * @default `15`
   */
  readonly autoPanSpeed = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /**
   * Whether pressing a node to drag it also selects it.
   *
   * @default `true`
   */
  readonly selectNodesOnDrag = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * Whether the ends of an edge can be dragged to another handle, unless an edge says otherwise.
   *
   * @default `false`
   */
  readonly edgesReconnectable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * The radius of the area at the end of an edge that starts a reconnection.
   *
   * @default `10`
   */
  readonly reconnectRadius = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /**
   * Whether handles can be connected, unless a node or handle says otherwise.
   *
   * @default `true`
   */
  readonly nodesConnectable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * `strict` connects a source with a target only, `loose` any two handles.
   *
   * @default `'strict'`
   */
  readonly connectionMode = input<ConnectionMode>();

  /**
   * The distance in which a connection snaps to a handle.
   *
   * @default `20`
   */
  readonly connectionRadius = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /**
   * How many pixels the pointer moves before a press on a handle starts a connection.
   *
   * @default `1`
   */
  readonly connectionDragThreshold = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /**
   * Whether two handles can be connected with one click on each.
   *
   * @default `true`
   */
  readonly connectOnClick = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * Moves the viewport when a connection is dragged to the edge of the container.
   *
   * @default `true`
   */
  readonly autoPanOnConnect = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * The path of the line shown while connecting.
   *
   * @default `'default'`
   */
  readonly connectionLineType = input<ConnectionLineType>();

  /**
   * Whether a connection may be made. Asked while the pointer is over a handle, so it must be fast. The
   * `canConnect` guard.
   *
   * @default every connection
   */
  readonly isValidConnection = input<IsValidConnection<E>>();

  /**
   * Asked before a new edge is added; may rewrite or refuse it, also later.
   *
   * @default accepts
   */
  readonly beforeConnect = input<BeforeConnect<E>>();

  /**
   * Asked before an edge is moved to another handle; may rewrite or refuse it, also later.
   *
   * @default accepts
   */
  readonly beforeReconnect = input<BeforeReconnect<E>>();

  /**
   * Asked before nodes and edges are deleted; may reduce or refuse the deletion, also later.
   *
   * @default accepts
   */
  readonly beforeDelete = input<OnBeforeDelete<N, E>>();

  /**
   * Whether nodes and edges can be selected, unless one says otherwise.
   *
   * @default `true`
   */
  readonly elementsSelectable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * Whether dragging the pane draws a selection rectangle without a key.
   *
   * @default `false`
   */
  readonly selectionOnDrag = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * Whether the rectangle selects nodes it contains or nodes it touches.
   *
   * @default `'full'`
   */
  readonly selectionMode = input<SelectionMode>();

  /**
   * Moves the viewport when the selection rectangle is dragged to the edge of the container.
   *
   * @default `true`
   */
  readonly autoPanOnSelection = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * The key that deletes the selection. `null` switches it off.
   *
   * @default `'Backspace'`
   */
  readonly deleteKeyCode = input<KeyCode | null>();

  /**
   * The key that draws a selection rectangle while it is held.
   *
   * @default `'Shift'`
   */
  readonly selectionKeyCode = input<KeyCode | null>();

  /**
   * The key that adds to the selection while it is held.
   *
   * @default `'Meta' on macOS, else 'Control'`
   */
  readonly multiSelectionKeyCode = input<KeyCode | null>();

  /**
   * The key that lets a drag move the viewport while it is held.
   *
   * @default `'Space'`
   */
  readonly panActivationKeyCode = input<KeyCode | null>();

  /**
   * The key that lets the wheel zoom while it is held.
   *
   * @default `'Meta' on macOS, else 'Control'`
   */
  readonly zoomActivationKeyCode = input<KeyCode | null>();

  /**
   * Where key presses are heard: anywhere in the document, or only while the focus is inside the flow. With
   * several flows on one page `element` keeps a key press from reaching all of them.
   *
   * @default `'document'`
   */
  readonly keyScope = input<KeyScope>();

  /**
   * Whether nodes can be focused with the keyboard, unless a node says otherwise.
   *
   * @default `true`
   */
  readonly nodesFocusable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * Whether edges can be focused with the keyboard, unless an edge says otherwise.
   *
   * @default `true`
   */
  readonly edgesFocusable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * Switches off selecting and moving elements with the keyboard.
   *
   * @default `false`
   */
  readonly disableKeyboardA11y = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * Labels and announcements that replace the built-in English ones.
   *
   * @default `{}`
   */
  readonly ariaLabelConfig = input<Partial<AriaLabelConfig>>();

  /**
   * Moves the viewport when a node or an edge outside the visible area gets the focus.
   *
   * @default `true`
   */
  readonly autoPanOnNodeFocus = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * Whether the first viewport shows all nodes.
   *
   * @default `false`
   */
  readonly fitView = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /**
   * How the initial `fitView` is done.
   *
   * @default `{}`
   */
  readonly fitViewOptions = input<FitViewOptions<N>>();

  /** Before changes to nodes are applied. The handler may filter, rewrite or extend them. */
  readonly nodeChanges = output<NodeChangeset<N>>();

  /** Before changes to edges are applied. The handler may filter, rewrite or extend them. */
  readonly edgeChanges = output<EdgeChangeset<E>>();

  /** When the flow meets a problem it can work around, with the code of upstream. */
  readonly flowError = output<FlowErrorEvent>();

  /** Once, when the flow is attached in the browser and its viewport is ready. */
  readonly init = output<WireloomInstance<N, E>>();

  /** Each time all nodes have been measured, again after nodes were added. */
  readonly nodesInitialized = output();

  /** While the viewport moves. */
  readonly move = output<MoveEvent>();

  /** When the viewport starts to move. */
  readonly moveStart = output<MoveEvent>();

  /** When the viewport has moved. */
  readonly moveEnd = output<MoveEvent>();

  /** When the wheel turns over the pane. */
  readonly paneScroll = output<WheelEvent | undefined>();

  /** On a click on the pane. */
  readonly paneClick = output<MouseEvent>();

  /** When a context menu is asked for on the pane. */
  readonly paneContextMenu = output<MouseEvent>();

  /** When the pointer enters the pane. */
  readonly paneMouseEnter = output<MouseEvent>();

  /** While the pointer moves over the pane. */
  readonly paneMouseMove = output<MouseEvent>();

  /** When the pointer leaves the pane. */
  readonly paneMouseLeave = output<MouseEvent>();

  /** On a click on a node. */
  readonly nodeClick = output<NodeEvent<N>>();

  /** On a double click on a node. */
  readonly nodeDoubleClick = output<NodeEvent<N>>();

  /** When a context menu is asked for on a node. */
  readonly nodeContextMenu = output<NodeEvent<N>>();

  /** When the pointer enters a node. */
  readonly nodeMouseEnter = output<NodeEvent<N>>();

  /** While the pointer moves over a node. */
  readonly nodeMouseMove = output<NodeEvent<N>>();

  /** When the pointer leaves a node. */
  readonly nodeMouseLeave = output<NodeEvent<N>>();

  /** When the user starts to drag a node. */
  readonly nodeDragStart = output<NodeDragEvent<N>>();

  /** While the user drags a node. */
  readonly nodeDrag = output<NodeDragEvent<N>>();

  /** When the user has dragged a node. */
  readonly nodeDragStop = output<NodeDragEvent<N>>();

  /** When the user starts to drag the box around the selected nodes. */
  readonly selectionDragStart = output<SelectionDragEvent<N>>();

  /** While the user drags the box around the selected nodes. */
  readonly selectionDrag = output<SelectionDragEvent<N>>();

  /** When the user has dragged the box around the selected nodes. */
  readonly selectionDragStop = output<SelectionDragEvent<N>>();

  /** On a click on an edge. */
  readonly edgeClick = output<EdgeEvent<E>>();

  /** On a double click on an edge. */
  readonly edgeDoubleClick = output<EdgeEvent<E>>();

  /** When a context menu is asked for on an edge. */
  readonly edgeContextMenu = output<EdgeEvent<E>>();

  /** When the pointer enters an edge. */
  readonly edgeMouseEnter = output<EdgeEvent<E>>();

  /** While the pointer moves over an edge. */
  readonly edgeMouseMove = output<EdgeEvent<E>>();

  /** When the pointer leaves an edge. */
  readonly edgeMouseLeave = output<EdgeEvent<E>>();

  /** When a connection is made. In every mode but `controlled` the flow adds the edge itself. */
  readonly connect = output<Connection>();

  /** When the user starts to drag a connection. */
  readonly connectStart = output<ConnectStartEvent>();

  /** When the user lets go of a connection, valid or not. */
  readonly connectEnd = output<ConnectEndEvent<N>>();

  /** When a click on a handle starts a connection. */
  readonly clickConnectStart = output<ConnectStartEvent>();

  /** When the second click ends a connection, valid or not. */
  readonly clickConnectEnd = output<ConnectEndEvent<N>>();

  /** When the end of an edge is dropped on another handle. */
  readonly reconnect = output<ReconnectEvent<E>>();

  /** When the user starts to drag the end of an edge. */
  readonly reconnectStart = output<ReconnectStartEvent<E>>();

  /** When the user lets go of the end of an edge, valid or not. */
  readonly reconnectEnd = output<ReconnectEndEvent<N, E>>();

  /** When the selected nodes or edges change. */
  readonly selectionChange = output<FlowSelection<N, E>>();

  /** When the user starts to draw a selection rectangle. */
  readonly selectionStart = output<MouseEvent>();

  /** When the user has drawn a selection rectangle. */
  readonly selectionEnd = output<MouseEvent>();

  /** When a context menu is asked for on the box around the selected nodes. */
  readonly selectionContextMenu = output<SelectionEvent<N>>();

  /** On a click on the box around the selected nodes. */
  readonly selectionClick = output<SelectionEvent<N>>();

  /** After nodes were deleted by the user or `deleteElements`. */
  readonly nodesDelete = output<N[]>();

  /** After edges were deleted by the user or `deleteElements`. */
  readonly edgesDelete = output<E[]>();

  /** After a deletion, with everything it removed. */
  readonly delete = output<FlowSelection<N, E>>();

  /** The flow instance, for a template: `#flow="wlFlow"`, then `flow.instance.fitView()`. */
  get instance(): WireloomInstance<N, E> {
    return this.scope.injector.get(FLOW_INSTANCE) as unknown as WireloomInstance<N, E>;
  }

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    const { injector } = this.scope;

    // The directive has an input for each option, by the same name.
    destroyRef.onDestroy(injector.get(FlowOptions).connect(this as unknown as FlowOptionSource));
    destroyRef.onDestroy(
      injector.get(ViewportState).connect({
        value: this.viewport,
        write: (viewport) => {
          this.viewportChange.emit(viewport);
        },
      }),
    );
    const events = injector.get(FlowEvents);
    const outputs = this as unknown as Record<FlowOutputName, OutputEmitterRef<unknown>>;
    for (const name of outputNames) {
      destroyRef.onDestroy(
        events.on(name, (payload) => {
          outputs[name].emit(payload);
        }),
      );
    }
    this.scope.start();

    // Runs in the browser only.
    afterNextRender(() => {
      destroyRef.onDestroy(injector.get(FlowMeasurer).observeContainer(element));
      this.scope.beforeRelease = this.pipeline.attach(element);
    });
  }
}
