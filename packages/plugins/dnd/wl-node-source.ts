import {
  DestroyRef,
  Directive,
  ElementRef,
  HostAttributeToken,
  ViewContainerRef,
  computed,
  inject,
  input,
  signal,
  untracked,
  type ComponentRef,
  type TemplateRef,
  type WritableSignal,
} from '@angular/core';
import type { XYPosition } from '@wireloom/primitives';
import { DragPreview, type PreviewState } from './drag-preview';
import { DropZones } from './drop-zones';
import type { NodeSourceItem, NodeSourcePreviewContext } from './types';
import { WlDropZone } from './wl-drop-zone';

/** How far a pointer moves before a press is a drag, in pixels. */
const THRESHOLD = 4;

/** One press of one pointer. */
interface Press {
  readonly pointerId: number;
  readonly start: XYPosition;
  /** Set once the pointer has moved far enough. */
  drag?: {
    readonly preview: ComponentRef<DragPreview>;
    readonly state: WritableSignal<PreviewState>;
    zone: WlDropZone | undefined;
  };
}

/**
 * A palette item. Drag it with a mouse, a finger or a pen onto a `wlDropZone` to add a node there, or press Enter or
 * Space on it to add one in the middle of the viewport. It takes a node type, or what the node shall be made of.
 *
 * It is focusable and has the role of a button. Its name comes from its content, or from `aria-label`.
 *
 * @example
 * ```html
 * <button type="button" wlNodeSource="task">Task</button>
 * <div [wlNodeSource]="{ type: 'task', data: { label: 'Review' } }">Review</div>
 * ```
 */
@Directive({
  selector: '[wlNodeSource]',
  exportAs: 'wlNodeSource',
  host: {
    '[attr.role]': 'role',
    '[attr.tabindex]': 'tabindex',
    '[style.touch-action]': 'nodeSourceTouchAction()',
    '[style.user-select]': "'none'",
    '[style.-webkit-user-select]': "'none'",
    '[style.-webkit-touch-callout]': "'none'",
    '[style.cursor]': "'grab'",
    '(pointerdown)': 'press($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'release($event)',
    '(pointercancel)': 'abandon($event)',
    '(lostpointercapture)': 'abandon($event)',
    '(keydown)': 'key($event)',
    '(click)': 'click($event)',
    '(contextmenu)': 'menu($event)',
    '(dragstart)': '$event.preventDefault()',
  },
})
export class WlNodeSource {
  /** The type of the node to add, or the node without its id and position. */
  readonly wlNodeSource = input.required<string | NodeSourceItem>();

  /** The only zone this item goes to. Without it any zone, and the first one for the keyboard. */
  readonly nodeSourceTarget = input<WlDropZone>();

  /** What is shown at the pointer while the item is dragged. By default its label in a box. */
  readonly nodeSourcePreview = input<TemplateRef<NodeSourcePreviewContext>>();

  /**
   * The CSS `touch-action` of the item. In a panel that scrolls up and down set `pan-y`: a swipe up or down then
   * scrolls, and one to the side drags.
   *
   * @default 'none'
   */
  readonly nodeSourceTouchAction = input('none');

  /** What the item makes. */
  private readonly item = computed<NodeSourceItem>(() => {
    const source = this.wlNodeSource();
    return typeof source === 'string' ? { type: source } : source;
  });

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly views = inject(ViewContainerRef);
  private readonly zones = inject(DropZones);
  private readonly around = inject(WlDropZone, { optional: true });
  /** A native button says so itself. */
  private readonly native = this.element.tagName === 'BUTTON';
  /** The role of the element, the one it was written with first. */
  protected readonly role =
    inject(new HostAttributeToken('role'), { optional: true }) ?? (this.native ? null : 'button');
  /** Makes an element that is no button reachable. */
  protected readonly tabindex =
    inject(new HostAttributeToken('tabindex'), { optional: true }) ?? (this.native ? null : '0');

  private readonly pressed = signal<Press | undefined>(undefined);
  private readonly moving = signal(false);
  /** Whether the item is being dragged. */
  readonly dragging = this.moving.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.end();
    });
  }

  /**
   * Adds the node in the middle of the viewport with the command `dnd.insert`, as Enter and Space do.
   *
   * @returns the id of the new node, `null` when none was added
   */
  async insert(): Promise<string | null> {
    const zone = untracked(() => this.nodeSourceTarget() ?? this.around ?? this.zones.all()[0]);
    const item = untracked(this.item);
    if (!zone || !untracked(() => zone.accepts(item.type))) return null;
    const { commands, announcer } = zone.runtime;
    const id = (await commands.execute('dnd.insert', item)) ?? null;
    const message = untracked(zone.dropZoneAnnouncement);
    if (id !== null && message) announcer.announce(message);
    return id;
  }

  /** Takes the pointer, which may become a drag. */
  protected press(event: PointerEvent): void {
    // A second finger is another pointer than the first, and only one drag runs.
    if (event.button !== 0 || !event.isPrimary || this.pressed() || this.disabled()) return;
    this.pressed.set({ pointerId: event.pointerId, start: { x: event.clientX, y: event.clientY } });
    this.element.setPointerCapture(event.pointerId);
  }

  /** Starts the drag, and moves it. */
  protected move(event: PointerEvent): void {
    const press = this.pressed();
    if (press?.pointerId !== event.pointerId) return;
    // The release went to somebody else.
    if (event.buttons === 0) {
      this.end();
      return;
    }
    const at = { x: event.clientX, y: event.clientY };
    if (!press.drag) {
      if (Math.hypot(at.x - press.start.x, at.y - press.start.y) < THRESHOLD) return;
      this.begin(press, at);
    }
    this.follow(press, at);
  }

  /** Drops the item where the pointer lets go of it. */
  protected release(event: PointerEvent): void {
    const press = this.pressed();
    if (press?.pointerId !== event.pointerId) return;
    const at = { x: event.clientX, y: event.clientY };
    const zone = press.drag && this.zoneAt(at);
    const item = untracked(this.item);
    this.end();
    void zone?.drop(item, at);
  }

  /** Ends a press that the browser has taken over. */
  protected abandon(event: PointerEvent): void {
    if (this.pressed()?.pointerId === event.pointerId) this.end();
  }

  /** Escape ends a drag, Enter and Space add the item. */
  protected key(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.pressed()?.drag) {
      event.preventDefault();
      // The flow would clear its selection.
      event.stopPropagation();
      this.end();
      return;
    }
    if ((event.key !== 'Enter' && event.key !== ' ') || this.disabled()) return;
    // The keys of a flow are not meant here.
    event.stopPropagation();
    // A button makes a click of it.
    if (this.native) return;
    event.preventDefault();
    if (!event.repeat) void this.insert();
  }

  /** A click without a pointer: Enter or Space on a button, or assistive technology. */
  protected click(event: MouseEvent): void {
    if (event.detail === 0 && !this.disabled()) void this.insert();
  }

  /** A long press asks for a menu, which would end the drag. */
  protected menu(event: Event): void {
    if (this.pressed()) event.preventDefault();
  }

  private disabled(): boolean {
    return (this.element as Partial<HTMLButtonElement>).disabled === true;
  }

  private begin(press: Press, at: XYPosition): void {
    // So that Escape arrives here. Safari gives a button no focus for a click.
    this.element.focus({ preventScroll: true });
    const state = signal<PreviewState>({ at, zoom: 1, origin: [0, 0], over: false });
    const preview = this.views.createComponent(DragPreview);
    preview.setInput('item', untracked(this.item));
    preview.setInput('template', untracked(this.nodeSourcePreview));
    preview.setInput('state', state);
    (preview.location.nativeElement as Partial<HTMLElement>).showPopover?.();
    press.drag = { preview, state, zone: undefined };
    this.moving.set(true);
  }

  /** Moves the preview to where the node would be, and marks the zone. */
  private follow({ drag }: Press, at: XYPosition): void {
    if (!drag) return;
    const zone = this.zoneAt(at);
    if (zone !== drag.zone) {
      drag.zone?.hover(false);
      zone?.hover(true);
      drag.zone = zone;
    }
    untracked(() => {
      if (!zone) {
        drag.state.set({ at, zoom: 1, origin: [0, 0], over: false });
        return;
      }
      const { viewport, options } = zone.runtime;
      drag.state.set({
        at: viewport.flowToScreenPosition(viewport.screenToFlowPosition(at)),
        zoom: viewport.viewport().zoom,
        origin: options.get('nodeOrigin')(),
        over: true,
      });
    });
  }

  private zoneAt(at: XYPosition): WlDropZone | undefined {
    return untracked(() => {
      const zone = this.zones.at(at);
      const target = this.nodeSourceTarget();
      if (!zone || (target && zone !== target) || !zone.accepts(this.item().type)) return undefined;
      // A palette inside of a flow lies above it, and so does the minimap.
      const { kind } = zone.runtime.input.hitTest(at).part;
      return kind === 'panel' || kind === 'minimap' ? undefined : zone;
    });
  }

  private end(): void {
    const press = this.pressed();
    if (!press) return;
    this.pressed.set(undefined);
    press.drag?.zone?.hover(false);
    press.drag?.preview.destroy();
    this.moving.set(false);
    if (this.element.hasPointerCapture(press.pointerId)) this.element.releasePointerCapture(press.pointerId);
  }
}
