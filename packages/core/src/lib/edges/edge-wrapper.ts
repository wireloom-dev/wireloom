import {
  Component,
  DestroyRef,
  ElementRef,
  Renderer2,
  ViewEncapsulation,
  inject,
  input,
  signal,
  type DoCheck,
} from '@angular/core';
import {
  errorMessages,
  getMarkerId,
  type Edge,
  type EdgeEndpoints,
  type EdgeMarkerType,
  type HandleType,
  type Position,
} from '@wireloom/kernel';
import {
  WlEdgeView,
  WlReconnectAnchor,
  toDeclarations,
  type Declarations,
  type Unregister,
} from '@wireloom/primitives';
import type { AttributeValues } from '../handle/attribute-writer';
import { toAttributes } from '../nodes/node-attributes';
import { interactionWidthOf } from './edge-inputs';
import { EdgeSurroundings, type EdgeLook } from './edge-surroundings';
import { EdgeText } from './edge-text';
import { EdgeView } from './edge-view';
import { ElementAttributes } from './element-attributes';

/** The centre of the area at an end of an edge: beside the handle, so that both can be grabbed. */
function anchorAt(type: HandleType, x: number, y: number, side: Position, radius: number) {
  const along = side === 'left' || side === 'right' ? 'x' : 'y';
  const shift = side === 'left' || side === 'top' ? -radius : radius;
  return { type, x: along === 'x' ? x + shift : x, y: along === 'y' ? y + shift : y };
}

type Anchor = ReturnType<typeof anchorAt>;

type Settings = ReturnType<EdgeSurroundings['settings']>;

/** Everything about an edge that stays the same while its ends move. */
interface Appearance {
  readonly edge: Edge;
  readonly look: EdgeLook;
  readonly settings: Settings;
  /** The ends that may be moved. */
  readonly ends: Edge['reconnectable'];
  readonly classes: string;
  readonly attributes: AttributeValues;
  readonly style: '' | Declarations | undefined;
  readonly markerStart: string | null;
  readonly markerEnd: string | null;
  /** The width of the invisible path. 0 for an edge that has none. */
  readonly width: number;
  /** Whether the two paths are all there is to draw, as for most edges. */
  readonly isPlain: boolean;
}

/** What the template of an edge shows. */
interface Drawing {
  readonly of: Appearance;
  /** Where it starts and ends. Written while the edge only moves, with the path. */
  at: EdgeEndpoints;
  /** The path. Empty for an edge that the application draws. */
  path: string;
  /** Where the label goes. */
  readonly labelX: number;
  readonly labelY: number;
}

/** The reference to a marker, as upstream writes it. */
const markerUrl = (marker: EdgeMarkerType | undefined, flowId: string): string | null =>
  marker ? `url('#${getMarkerId(marker, flowId)}')` : null;

function appearanceOf(edge: Edge, look: EdgeLook, settings: Settings): Appearance {
  const ends = edge.reconnectable ?? settings.reconnectable;
  const width = look.view ? 0 : interactionWidthOf(edge.interactionWidth);
  return {
    edge,
    look,
    settings,
    ends,
    classes: classesOf(edge, look.type, false, settings),
    attributes: attributesOf(edge, settings),
    style: edge.style && toDeclarations(edge.style),
    markerStart: markerUrl(edge.markerStart, settings.flowId),
    markerEnd: markerUrl(edge.markerEnd, settings.flowId),
    width,
    isPlain: width > 0 && !edge.label && !ends,
  };
}

/**
 * One edge: the `svg` with its stacking order, and in it the `g` with the classes and attributes of
 * upstream around the look of its type. An edge that is hidden or has no end points is an empty `svg`.
 */
@Component({
  selector: 'svg[wlKitEdge]',
  imports: [EdgeText, EdgeView, ElementAttributes, WlEdgeView, WlReconnectAnchor],
  templateUrl: './edge-wrapper.html',
  encapsulation: ViewEncapsulation.None,
})
export class EdgeWrapper implements DoCheck {
  private readonly around = inject(EdgeSurroundings);
  private readonly renderer = inject(Renderer2);
  private readonly element = inject<ElementRef<SVGElement>>(ElementRef).nativeElement;

  /** The edge. */
  readonly id = input.required<string>();

  /** Undefined for an edge that is not drawn. The one signal of an edge, written with the ones of all others. */
  protected readonly drawing = signal<Drawing | undefined>(undefined);

  /** Whether an end of the edge is being moved. */
  protected readonly reconnecting = signal(false);

  protected readonly reconnectRadius = this.around.reconnectRadius;

  private zIndex: number | undefined;
  private shown: { readonly id: string; readonly end: Unregister } | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.shown?.end());
  }

  /** Draws the edge of the id. Not `ngOnChanges`, for which Angular notes the input of every edge. */
  ngDoCheck(): void {
    const id = this.id();
    if (this.shown?.id === id) return;
    this.shown?.end();
    const end = this.around.writer.write('edge', id, () => {
      this.write();
    });
    this.shown = { id, end };
  }

  /** The classes, with the one for an edge whose end is under the pointer. */
  protected classes({ edge, look, ends, classes, settings }: Appearance): string {
    // Only at these edges is there something to hover, and a hover would run all others too.
    const isUpdating = (Boolean(ends) || look.view !== undefined) && this.around.hover.edgeId() === edge.id;
    return isUpdating ? classesOf(edge, look.type, true, settings) : classes;
  }

  /** The areas that move an end of the edge, for the ends that may be moved. */
  protected anchors({ at, of: { ends } }: Drawing): readonly Anchor[] {
    if (!ends) return [];
    const radius = this.reconnectRadius();
    return [
      anchorAt('source', at.sourceX, at.sourceY, at.sourcePosition, radius),
      anchorAt('target', at.targetX, at.targetY, at.targetPosition, radius),
    ].filter(({ type }) => ends === true || ends === type);
  }

  /**
   * Writes the path to the two paths of a plain edge, which is all that changes when a node moves. The bindings of the
   * template would cost a view per edge and step, and with thousands of edges that is a third of the step.
   *
   * It is also written before the view runs: a binding whose value is the one it had last writes nothing, and does
   * not know what was written here since.
   *
   * @returns whether they are there
   */
  private writePath(path: string): boolean {
    let line = this.element.firstElementChild?.firstElementChild;
    if (!line) return false;
    for (; line; line = line.nextElementSibling) this.renderer.setAttribute(line, 'd', path);
    return true;
  }

  private write(): void {
    const { edges, diagnostics } = this.around;
    const id = this.id();
    const edge = edges.edge(id);
    const at = edge && !edge.hidden ? edges.endpoints(id) : undefined;
    // There is nothing to stack either until the nodes are measured.
    if (!edge || !at) {
      this.drawing.set(undefined);
      return;
    }
    const zIndex = edges.zIndex(id);
    // A host binding would run in the view of the list, so every edge would run with this one.
    if (zIndex !== this.zIndex) this.renderer.setStyle(this.element, 'z-index', String(zIndex));
    this.zIndex = zIndex;

    const settings = this.around.settings();
    const look = this.around.look(edge.type);
    const before = this.drawing();
    const known = before?.of;
    const isSame = known?.edge === edge && known.look === look && known.settings === settings;
    // A look of the application follows the ends itself, and runs with this view only when it has to.
    if (isSame && (before?.at === at || (look.view && !known.ends))) return;
    const appearance = isSame ? known : appearanceOf(edge, look, settings);
    const { pathOptions } = edge;
    const [path, labelX, labelY] = look.view ? ['', 0, 0] : look.path(pathOptions ? { ...pathOptions, ...at } : at);
    // The elements have the last path, so another selection or colour writes none. An edge that was hidden and shown
    // again before the view ran has its elements still.
    const isWritten =
      appearance.isPlain && before?.of.isPlain !== false && (before?.path === path || this.writePath(path));
    if (isSame && isWritten && before) {
      // Without the signal the view does not run. When it runs for something else, it finds this path.
      before.at = at;
      before.path = path;
      return;
    }
    this.drawing.set({ of: appearance, at, path, labelX, labelY });
    if (!isSame && look.unknown !== undefined) diagnostics.report('011', errorMessages.error011(look.unknown));
  }
}

/**
 * In the order of upstream, behind the class that `wlEdgeView` has: they are written as one attribute, because
 * Angular adds the classes of a `[class]` binding one by one. The rules for `inactive` need to know
 * whether somebody listens, which nobody can.
 */
function classesOf(edge: Edge, type: string, isUpdating: boolean, { noPanClass, selectable }: Settings): string {
  let names = `wl-edge angular-flow__edge angular-flow__edge-${type}`;
  if (edge.class) names += ` ${edge.class}`;
  if (edge.className) names += ` ${edge.className}`;
  if (noPanClass) names += ` ${noPanClass}`;
  if (edge.selected) names += ' selected';
  if (edge.animated) names += ' animated';
  if (isUpdating) names += ' updating';
  if (edge.selectable ?? selectable) names += ' selectable';
  return names;
}

function attributesOf(edge: Edge, settings: Settings): AttributeValues {
  const { id, source, target, ariaLabel, ariaRole, domAttributes } = edge;
  const { messages } = settings;
  const focusable = edge.focusable ?? settings.focusable;
  const attributes: AttributeValues = {
    tabindex: focusable ? '0' : null,
    role: ariaRole ?? (focusable ? 'group' : 'img'),
    'aria-roledescription': messages['edge.ariaRoleDescription'],
    'data-id': id,
    'data-testid': `wl__edge-${id}`,
    // An empty label is none, and `null`, which data written for React Flow has, leaves the attribute out.
    'aria-label':
      ariaLabel === undefined || ariaLabel === '' ? messages['edge.ariaLabel']({ id, source, target }) : ariaLabel,
    'aria-describedby': focusable ? `angular-flow__edge-desc-${settings.flowId}` : null,
  };
  return domAttributes ? Object.assign(attributes, toAttributes(domAttributes)) : attributes;
}
