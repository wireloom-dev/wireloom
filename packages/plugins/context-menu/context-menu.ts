import { DOCUMENT } from '@angular/common';
import {
  DestroyRef,
  Directive,
  Injector,
  TemplateRef,
  afterRenderEffect,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import {
  injectFlowRuntime,
  type KeySample,
  type Unregister,
  type Viewport,
  type XYPosition,
} from '@wireloom/primitives';
import { MENU_SESSION, type MenuSession } from './session';
import { focusedElement, targetOf } from './shadow-root';
import type { ContextMenuKind, ContextMenuTarget, ContextMenuTemplates } from './types';

/** The menu that is open, and what ends it. */
interface Open extends MenuSession {
  readonly viewport: Viewport;
  readonly width: number;
  readonly height: number;
  /** The element with the focus when the menu was asked for. */
  readonly opener: HTMLElement | null;
  /** The element of the flow, where the focus goes when the opener is gone. */
  readonly root: HTMLElement | null;
  element: HTMLElement | null;
  remove: Unregister;
}

/**
 * Context menus for the nodes, the edges, the pane and the selection of a flow. The template is rendered in the
 * `root` layer while a menu is open, so a headless flow needs `wlPortalOutlet="root"`. It holds one `wlMenu`.
 *
 * The browser asks for the menu: a right click, a long press on a touch screen, `Shift+F10` or the context menu
 * key on a focused node, edge or selection. It closes on `Escape`, `Tab`, when the focus leaves it, when the
 * viewport moves or changes its size, and when its node or edge is deleted or hidden.
 *
 * A menu changes no selection, and neither does the right click.
 *
 * @example
 * ```html
 * <wire-loom [wlContextMenu]="{ node: nodeMenu }" [(nodes)]="nodes" />
 * <ng-template #nodeMenu>
 *   <div wlMenu aria-label="Node"><button wlMenuItem="tasks.duplicate">Duplicate</button></div>
 * </ng-template>
 * ```
 */
@Directive({
  selector: 'wire-loom[wlContextMenu], wl-flow-provider[wlContextMenu], [wlFlow][wlContextMenu]',
  exportAs: 'wlContextMenu',
})
export class WlContextMenu {
  /** One template for every kind, or one per kind. */
  readonly wlContextMenu = input.required<ContextMenuTemplates>();

  private readonly runtime = injectFlowRuntime();
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);

  private readonly open = signal<Open | null>(null);
  /** The element of the flow, which a key press does not tell of. */
  private root: HTMLElement | null = null;
  /** The menu that gave the focus back last: what it was about may only now be deleted. */
  private readonly returned = signal<Open | null>(null);

  constructor() {
    const { events, edges, viewport, input: pipeline } = this.runtime;
    const destroyRef = inject(DestroyRef);
    // Nothing of this is emitted on the server.
    const stops = [
      events.on('nodeContextMenu', ({ event, node }) => {
        this.asked(event, 'node', [node.id], []);
      }),
      events.on('edgeContextMenu', ({ event, edge }) => {
        this.asked(event, 'edge', [], [edge.id]);
      }),
      events.on('selectionContextMenu', ({ event, nodes: selected }) => {
        this.asked(
          event,
          'selection',
          selected.map(({ id }) => id),
          [...untracked(edges.selectedIds)],
        );
      }),
      events.on('paneContextMenu', (event) => {
        this.asked(event, 'pane', [], []);
      }),
      pipeline.onFocus((focus) => {
        if (focus) this.root = focus.event.currentTarget as HTMLElement;
      }),
      pipeline.onKey((sample) => {
        if (sample) this.key(sample);
      }),
    ];
    destroyRef.onDestroy(() => {
      for (const stop of stops) stop();
      this.close(false);
    });

    // A command may delete what the menu was about after the focus went back to it.
    afterRenderEffect(() => {
      const open = this.returned();
      if (!open || !this.gone(open.target)) return;
      this.returned.set(null);
      const active = focusedElement(open.root, this.document);
      if (active === null || active === this.document.body) this.focusBack({ opener: null, root: open.root });
    });

    // A menu stays where it was opened, so it goes when what it is beside moves away.
    effect(() => {
      const open = this.open();
      if (!open) return;
      const { x, y, zoom } = viewport.viewport();
      const { width, height } = viewport.size();
      const moved = x !== open.viewport.x || y !== open.viewport.y || zoom !== open.viewport.zoom;
      // A flow that was right-clicked before it was measured has no size to change.
      const resized = open.width > 0 && (width !== open.width || height !== open.height);
      if (moved || resized || this.gone(open.target)) {
        untracked(() => {
          // Going back to a node that was moved out of sight would pan the flow back to it.
          this.end(true, this.isOutOfSight(open.target));
        });
      }
    });
  }

  /** Closes the menu that is open. The focus goes back if it is in the menu. */
  close(restore = true): void {
    this.end(restore, false);
  }

  private end(restore: boolean, outOfSight: boolean): void {
    const open = untracked(this.open);
    if (!open) return;
    this.open.set(null);
    // First, while the menu that has the focus is still there.
    if (restore && open.element?.contains(focusedElement(open.element, this.document))) {
      this.focusBack(outOfSight ? { opener: null, root: open.root } : open);
      this.returned.set(open);
    }
    open.remove();
  }

  /** The browser asked for a menu. */
  private asked(event: MouseEvent, kind: ContextMenuKind, nodes: string[], edges: string[]): void {
    const template = this.templateFor(kind);
    // A text field keeps the menu of the browser, with copy and paste.
    if (!template || isTextField(targetOf(event))) return;
    event.preventDefault();
    this.root = event.currentTarget as HTMLElement | null;
    this.show(template, { x: event.clientX, y: event.clientY }, kind, nodes, edges);
  }

  /**
   * `Shift+F10` and the context menu key on a focused node, edge or selection. Not every system makes a
   * `contextmenu` event of them, macOS for one, so the keys are heard here and the browser's own is stopped.
   */
  private key(sample: KeySample): void {
    const { key, modifiers, down, repeat, inInput, target, event } = sample;
    const asks = key === 'ContextMenu' || (key === 'F10' && modifiers.shift);
    if (!asks || !down || repeat || inInput || !target || target.boundaries.has('nokey')) return;
    const { owner, part } = target;
    let kind: ContextMenuKind;
    let nodes: string[] = [];
    let edges: string[] = [];
    if (part.kind === 'nodes-selection') {
      kind = 'selection';
      nodes = [...untracked(this.runtime.nodes.selectedIds)];
      edges = [...untracked(this.runtime.edges.selectedIds)];
    } else if (owner) {
      kind = owner.kind;
      if (kind === 'node') nodes = [owner.id];
      else edges = [owner.id];
    } else return;
    const template = this.templateFor(kind);
    if (!template) return;
    sample.preventDefault();
    const box = (targetOf(event) as Element).getBoundingClientRect();
    this.show(template, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, kind, nodes, edges);
  }

  private templateFor(kind: ContextMenuKind): TemplateRef<unknown> | undefined {
    const templates = this.wlContextMenu();
    return templates instanceof TemplateRef ? templates : templates[kind];
  }

  private show(
    template: TemplateRef<unknown>,
    point: XYPosition,
    kind: ContextMenuKind,
    nodes: string[],
    edges: string[],
  ): void {
    this.close(true);

    const { viewport, portals } = this.runtime;
    const view = this.document.defaultView;
    const at = untracked(viewport.viewport);
    const { width, height } = untracked(viewport.size);
    const origin = viewport.flowToScreenPosition({ x: 0, y: 0 });
    const { root } = this;
    const active = focusedElement(root, this.document);
    const opener = active === this.document.body ? null : (active as HTMLElement | null);
    const target: ContextMenuTarget = {
      kind,
      nodes,
      edges,
      position: viewport.screenToFlowPosition(point, { snapToGrid: false }),
    };
    // The kit writes its flow from left to right, so the direction is the one around it.
    const around = root?.parentElement;
    const open: Open = {
      target,
      point,
      bounds: { x: origin.x - at.x, y: origin.y - at.y, width, height },
      direction: around && view?.getComputedStyle(around).direction === 'rtl' ? 'rtl' : 'ltr',
      viewport: at,
      width,
      height,
      opener,
      root,
      element: null,
      remove: () => undefined,
      close: (restore) => {
        if (untracked(this.open) === open) this.close(restore);
      },
      attach: (element) => {
        open.element = element;
      },
    };
    const injector = Injector.create({ parent: this.injector, providers: [{ provide: MENU_SESSION, useValue: open }] });
    open.remove = portals.add('root', { template, injector });
    this.open.set(open);
  }

  /** Whether something a menu is about was deleted or hidden. */
  private gone({ nodes, edges }: ContextMenuTarget): boolean {
    return (
      nodes.some((id) => !shown(this.runtime.nodes.node(id))) || edges.some((id) => !shown(this.runtime.edges.edge(id)))
    );
  }

  /** Whether the node of a node menu is wholly outside of what the flow shows. */
  private isOutOfSight({ kind, nodes: [id] }: ContextMenuTarget): boolean {
    const box = kind === 'node' && id !== undefined ? this.runtime.nodes.geometry(id)?.bounds : undefined;
    if (!box) return false;
    const { x, y, zoom } = untracked(this.runtime.viewport.viewport);
    const { width, height } = untracked(this.runtime.viewport.size);
    return box.x2 * zoom + x <= 0 || box.x * zoom + x >= width || box.y2 * zoom + y <= 0 || box.y * zoom + y >= height;
  }

  private focusBack({ opener, root }: Pick<Open, 'opener' | 'root'>): void {
    const to = opener?.isConnected ? opener : root;
    if (!to) return;
    to.focus({ preventScroll: true });
    // The element of a flow takes no focus by itself.
    if (focusedElement(to, this.document) !== to) {
      to.tabIndex = -1;
      to.focus({ preventScroll: true });
    }
  }
}

/** Whether an element is one the user writes in. */
function isTextField(target: EventTarget | null): boolean {
  const element = target as Partial<HTMLInputElement> | null;
  if (element?.isContentEditable === true || element?.nodeName === 'TEXTAREA') return true;
  // Only an input that takes text has a selection.
  return element?.nodeName === 'INPUT' && element.selectionStart !== null;
}

/** Whether a node or an edge is there to have a menu. */
function shown(element: { readonly hidden?: boolean } | undefined): boolean {
  return element !== undefined && element.hidden !== true;
}
