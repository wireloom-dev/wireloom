import { DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  afterRenderEffect,
  booleanAttribute,
  computed,
  contentChild,
  inject,
  input,
  numberAttribute,
  output,
  untracked,
  viewChild,
  type Type,
} from '@angular/core';
import { injectPartInputs, type PartInputs } from '@wireloom/core';
import {
  defaults,
  getMiniMapView,
  type MiniMapMoveOptions,
  type Node,
  type PanelPosition,
  type XYPosition,
} from '@wireloom/kernel';
import {
  ElementRegistry,
  FLOW_ID,
  FlowAnnouncer,
  FlowOptions,
  InputPipeline,
  Keymap,
  NodesState,
  ViewportState,
  type NodeEvent,
  type TargetEventType,
} from '@wireloom/primitives';
import { flowPositionAt, maskPath } from './minimap-geometry';
import { MiniMapPan, MiniMapZoom, addMiniMapGesture, minimapNodeOf, type MiniMapControl } from './minimap-gestures';
import { MiniMapNodeTemplate } from './minimap-node';
import { MiniMapNodes, type MiniMapLook } from './minimap-nodes';
import { nodesBounds } from './nodes-bounds';

const { arrowKeyDiffs, arrowKeyShiftFactor } = defaults;
/** How far an arrow key moves the view, in pixels of the screen. */
const ARROW_KEY_PAN = 50;

/** How many minimaps each flow has had, by the state of its nodes, so that each gets an id of its own. */
const counts = new WeakMap<NodesState, number>();

/** A value for every node of the minimap, or a function of the node. */
export type MiniMapNodeValue<NodeType extends Node = Node> = string | ((node: NodeType) => string);

/** The payload of `(minimapClick)`. */
export interface MiniMapClickEvent {
  /** The native event. */
  readonly event: MouseEvent;
  /** The place in flow coordinates. */
  readonly position: XYPosition;
}

/**
 * A small picture of the flow with the part that is visible.
 *
 * With `pannable` a drag on it moves the viewport, and with `zoomable` the wheel zooms. Without it the wheel does
 * nothing, and the page does not scroll. A pannable one also takes the focus, and the arrow keys move the view, four
 * times as far with Shift; not with `disableKeyboardA11y`. The drag and the wheel are gestures of the flow,
 * `minimap-pan` and `minimap-zoom`, which `withGestures()` can replace or remove. For a gesture the minimap
 * is the part `minimap`, and each node on it the part `custom` with the name `wl-minimap-node` and the id of the
 * node.
 *
 * Without a `nodeColor` a node has the `background` of its `style`, then the colour of the stylesheet.
 *
 * @example
 * ```html
 * <wire-loom [nodes]="nodes"><wl-minimap pannable zoomable /></wire-loom>
 * ```
 */
@Component({
  selector: 'wl-minimap',
  imports: [MiniMapNodes],
  template: `
    <svg
      #svg
      class="angular-flow__minimap-svg"
      role="img"
      [attr.tabindex]="usesKeys() ? 0 : null"
      [attr.aria-keyshortcuts]="usesKeys() ? 'ArrowUp ArrowDown ArrowLeft ArrowRight' : null"
      [attr.width]="given.width()"
      [attr.height]="given.height()"
      [attr.viewBox]="viewBox()"
      [attr.aria-labelledby]="label() ? labelId() : null"
    >
      @if (label(); as text) {
        <svg:title [attr.id]="labelId()">{{ text }}</svg:title>
      }
      <svg:g wlKitMiniMapNodes [look]="look" />
      <svg:path
        class="angular-flow__minimap-mask"
        fill-rule="evenodd"
        pointer-events="none"
        [attr.d]="mask()"
        [style.--global--xy-minimap-mask-stroke-width-props]="strokeWidthOfMask()"
      />
    </svg>
  `,
  encapsulation: ViewEncapsulation.None,
  host: {
    'data-testid': 'wl__minimap',
    // No static class, which would take away the sides while the element hydrates; see `Panel`.
    '[class]': "'angular-flow__panel angular-flow__minimap ' + sides()",
    '[style.--global--xy-minimap-background-color-props]': 'given.bgColor()',
    '[style.--global--xy-minimap-mask-background-color-props]': 'given.maskColor()',
    '[style.--global--xy-minimap-mask-stroke-color-props]': 'given.maskStrokeColor()',
    '[style.--global--xy-minimap-node-background-color-props]': 'colorOfAll(given.nodeColor())',
    '[style.--global--xy-minimap-node-stroke-color-props]': 'colorOfAll(given.nodeStrokeColor())',
    '[style.--global--xy-minimap-node-stroke-width-props]': 'given.nodeStrokeWidth()',
    '[style.display]': "given.hidden?.() ? 'none' : null",
  },
})
export class MiniMap<NodeType extends Node = Node> {
  /** The nodes, for the types of the other inputs and the outputs only. It is never read. */
  readonly nodesOf = input<readonly NodeType[]>();

  /** The colour of a node. */
  readonly nodeColor = input<MiniMapNodeValue<NodeType>>();

  /** The colour of the border of a node. */
  readonly nodeStrokeColor = input<MiniMapNodeValue<NodeType>>();

  /** A class for a node. */
  readonly nodeClass = input<MiniMapNodeValue<NodeType>>();

  /**
   * The radius of the corners of a node.
   *
   * @default 5
   */
  readonly nodeBorderRadius = input(5, { transform: (value: unknown) => numberAttribute(value, 5) });

  /** The width of the border of a node. */
  readonly nodeStrokeWidth = input<number>();

  /**
   * A component that draws each node, as SVG: its selector is a `g` element with an attribute, such as
   * `g[appMiniMapNode]`. It gets the fields of `MiniMapNodeProps` for which it has an input.
   */
  readonly nodeComponent = input<Type<unknown>>();

  /** The colour of the background. */
  readonly bgColor = input<string>();

  /** The colour of the part that is not visible. */
  readonly maskColor = input<string>();

  /** The colour of the border of the visible part. */
  readonly maskStrokeColor = input<string>();

  /** The width of the border of the visible part, in pixels of the minimap. */
  readonly maskStrokeWidth = input<number>();

  /**
   * The radius of the corners of the visible part, in flow units.
   *
   * @default 0
   */
  readonly maskBorderRadius = input(0, { transform: (value: unknown) => numberAttribute(value, 0) });

  /**
   * Where the minimap is.
   *
   * @default 'bottom-right'
   */
  readonly position = input<PanelPosition>('bottom-right');

  /**
   * Whether dragging in the minimap pans the flow.
   *
   * @default false
   */
  readonly pannable = input(false, { transform: booleanAttribute });

  /**
   * Whether the wheel zooms the flow over the minimap.
   *
   * @default false
   */
  readonly zoomable = input(false, { transform: booleanAttribute });

  /**
   * Whether dragging moves the other way.
   *
   * @default false
   */
  readonly inversePan = input(false, { transform: booleanAttribute });

  /**
   * How much one step of the wheel zooms.
   *
   * @default 1
   */
  readonly zoomStep = input(1, { transform: (value: unknown) => numberAttribute(value, 1) });

  /**
   * The space around the nodes and the visible part, in pixels of the minimap.
   *
   * @default 5
   */
  readonly offsetScale = input(5, { transform: (value: unknown) => numberAttribute(value, 5) });

  /**
   * The width in pixels.
   *
   * @default 200
   */
  readonly width = input(200, { transform: (value: unknown) => numberAttribute(value, 200) });

  /**
   * The height in pixels.
   *
   * @default 150
   */
  readonly height = input(150, { transform: (value: unknown) => numberAttribute(value, 150) });

  /** The accessible name. From the messages by default; `null` for none. */
  readonly ariaLabel = input<string | null>();

  /** The minimap was clicked, on a node or beside it. */
  readonly minimapClick = output<MiniMapClickEvent>();

  /** A node was clicked. */
  readonly nodeClick = output<NodeEvent<NodeType>>();

  /** A node was double-clicked. */
  readonly nodeDoubleClick = output<NodeEvent<NodeType>>();

  /** The pointer came over a node. */
  readonly nodeMouseEnter = output<NodeEvent<NodeType>>();

  /** The pointer moved over a node. */
  readonly nodeMouseMove = output<NodeEvent<NodeType>>();

  /** The pointer left a node. */
  readonly nodeMouseLeave = output<NodeEvent<NodeType>>();

  /** What it shows: the inputs, unless an agent has changed them. */
  protected readonly given: PartInputs<MiniMap<NodeType>> = injectPartInputs('minimap', this);
  private readonly host = inject<ElementRef<Element>>(ElementRef).nativeElement;
  private readonly svg = viewChild.required<ElementRef<Element>>('svg');
  private readonly template = contentChild(MiniMapNodeTemplate);
  private readonly flowId = inject(FLOW_ID);
  private readonly nodes = inject(NodesState);
  private readonly viewport = inject(ViewportState);
  private readonly messages = inject(FlowAnnouncer).messages;
  private readonly options = inject(FlowOptions);
  private readonly minZoom = this.options.get('minZoom');
  private readonly maxZoom = this.options.get('maxZoom');
  private readonly translateExtent = this.options.get('translateExtent');
  private readonly disableKeyboardA11y = this.options.get('disableKeyboardA11y');

  private readonly bounds = nodesBounds(this.nodes);
  private readonly view = computed(() =>
    getMiniMapView(
      this.bounds(),
      this.viewport.viewport(),
      this.viewport.size(),
      { width: this.given.width(), height: this.given.height() },
      this.given.offsetScale(),
    ),
  );

  /** Whether the arrow keys move the view while the minimap has the focus. */
  protected readonly usesKeys = computed(() => this.given.pannable() && !this.disableKeyboardA11y());
  /** The class of each side the element touches. */
  protected readonly sides = computed(() => this.given.position().split('-').join(' '));
  private readonly place = (counts.get(this.nodes) ?? 0) + 1;
  /** The id of the title: as upstream for the first minimap of a flow, with its place for another one. */
  protected readonly labelId = computed(
    () => `angular-flow__minimap-desc-${this.flowId()}${this.place > 1 ? `-${String(this.place)}` : ''}`,
  );
  /** The accessible name; empty for none. */
  protected readonly label = computed(() => {
    const given = this.given.ariaLabel();
    return given === undefined ? this.messages()['minimap.ariaLabel'] : given;
  });
  /** What the picture covers. */
  protected readonly viewBox = computed(() => {
    const { x, y, width, height } = this.view().viewBox;
    return [x, y, width, height].join(' ');
  });
  /** The part that is not visible. */
  protected readonly mask = computed(() => {
    const view = this.view();
    return maskPath(view, this.given.offsetScale() * view.scale, this.given.maskBorderRadius());
  });
  /**
   * In flow units. Here and not on the host, whose bindings run with the view around the minimap: that one would
   * run whenever the scale changes.
   */
  protected readonly strokeWidthOfMask = computed(() => {
    const width = this.given.maskStrokeWidth();
    return width === undefined ? undefined : width * this.view().scale;
  });
  /** How the nodes look. */
  protected readonly look: MiniMapLook = {
    color: (node) => this.valueFor(this.given.nodeColor(), node),
    strokeColor: (node) => this.valueFor(this.given.nodeStrokeColor(), node),
    nodeClass: (node) => this.valueFor(this.given.nodeClass(), node),
    strokeWidth: this.given.nodeStrokeWidth,
    borderRadius: this.given.nodeBorderRadius,
    view: computed(() => this.template()?.template ?? this.nodeComponent()),
  };

  constructor() {
    counts.set(this.nodes, this.place);
    const input = inject(InputPipeline);
    const destroyRef = inject(DestroyRef);
    const document = inject(DOCUMENT);
    // Without this a drag on the minimap would move the canvas behind it.
    destroyRef.onDestroy(inject(ElementRegistry).register(this.host, { kind: 'minimap' }));

    const control: MiniMapControl = {
      owns: (event) => this.owns(event),
      zoomable: () => untracked(this.given.zoomable),
      moveOptions: () => untracked(() => this.moveOptions()),
    };
    destroyRef.onDestroy(
      inject(Keymap).bind({
        keyCode: Object.keys(arrowKeyDiffs).flatMap((key) => [key, `Shift+${key}`]),
        command: 'viewport.panBy',
        when: ({ target, event }) => target?.part.kind === 'minimap' && untracked(this.usesKeys) && this.owns(event),
        inputFor: ({ key, modifiers }) => {
          const { x = 0, y = 0 } = arrowKeyDiffs[key] ?? {};
          // To see what is on the right, the content goes to the left.
          const step = -ARROW_KEY_PAN * (modifiers.shift ? arrowKeyShiftFactor : 1);
          return { x: x * step, y: y * step };
        },
        actInsideInputWithModifier: false,
      }),
    );
    // None of this runs on the server.
    afterRenderEffect((onCleanup) => {
      if (!this.given.pannable()) return;
      onCleanup(
        addMiniMapGesture(input, 'minimap-pan', control, (minimaps) => new MiniMapPan(this.viewport, minimaps)),
      );
    });
    afterNextRender(() => {
      // By the test of upstream.
      const isMac = document.defaultView?.navigator.userAgent.includes('Mac') ?? false;
      destroyRef.onDestroy(
        addMiniMapGesture(
          input,
          'minimap-zoom',
          control,
          (minimaps) => new MiniMapZoom(this.viewport, minimaps, isMac),
        ),
      );
      for (const stop of this.listen(input)) destroyRef.onDestroy(stop);
    });
  }

  /** A colour for all nodes. A function gives each one its own, on its shape. */
  protected colorOfAll(value: MiniMapNodeValue<NodeType> | undefined): string | undefined {
    return typeof value === 'string' ? value : undefined;
  }

  private valueFor(value: MiniMapNodeValue<NodeType> | undefined, node: Node): string | undefined {
    return typeof value === 'function' ? value(node as NodeType) : value;
  }

  private moveOptions(): MiniMapMoveOptions {
    return {
      scale: this.view().scale,
      size: this.viewport.size(),
      minZoom: this.minZoom(),
      maxZoom: this.maxZoom(),
      translateExtent: this.translateExtent(),
      inversePan: this.given.inversePan(),
      zoomStep: this.given.zoomStep(),
    };
  }

  /** Whether an event is on this minimap. */
  private owns(event: Event): boolean {
    // Angular repeats a click from before the hydration after the browser is done with it. Such an event has no path,
    // and to ask for one is an error.
    const path = event.eventPhase === 101 ? [] : event.composedPath();
    if (path.length > 0) return path.includes(this.host);
    // One that was made by a test has no target either, and is on every minimap.
    return !event.target || this.host.contains(event.target as Element);
  }

  private listen(input: InputPipeline): (() => void)[] {
    /** The pointer leaves a node by an event that is somewhere else. */
    let entered: string | undefined;
    const outputs = {
      click: this.nodeClick,
      'double-click': this.nodeDoubleClick,
      enter: this.nodeMouseEnter,
      move: this.nodeMouseMove,
      leave: this.nodeMouseLeave,
    } as const satisfies Partial<Record<TargetEventType, unknown>>;
    const stops = (Object.keys(outputs) as (keyof typeof outputs)[]).map((type) =>
      input.onTarget('custom', type, ({ part, event }) => {
        const id = minimapNodeOf(part);
        if (id === undefined || !(type === 'leave' ? entered === id : this.owns(event))) return;
        if (type === 'enter') entered = id;
        else if (type === 'leave') entered = undefined;
        const node = untracked(() => this.nodes.node(id)) as NodeType | undefined;
        // The pointer also leaves a node that was just removed. There is nothing left to tell.
        if (node) outputs[type].emit({ event, node });
        if (type === 'click') this.reportClick(event);
      }),
    );
    return [
      ...stops,
      input.onTarget('minimap', 'click', ({ event }) => {
        if (this.owns(event)) this.reportClick(event);
      }),
    ];
  }

  private reportClick(event: MouseEvent): void {
    const { left, top, width, height } = this.svg().nativeElement.getBoundingClientRect();
    const point = { x: event.clientX - left, y: event.clientY - top };
    this.minimapClick.emit({ event, position: flowPositionAt(point, { width, height }, untracked(this.view)) });
  }
}
