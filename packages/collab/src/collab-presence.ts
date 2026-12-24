import { Component, ViewEncapsulation, computed } from '@angular/core';
import { edgePaths } from '@wireloom/kernel';
import { EDGE_PATHS, WlPortal, injectExtensions, injectFlowRuntime, type EdgePathMap } from '@wireloom/primitives';
import { textOn } from './colors';
import { injectCollab } from './inject-collab';

/**
 * Shows the others in the flow: the cursor of each with the name, and a frame around what they have selected. Put it
 * into a flow with `wlCollab`.
 *
 * It is a picture and nothing to use: it takes no clicks, and assistive technology does not hear of every move. For
 * a list of who is there, use `participants` of `injectCollab()`.
 *
 * @example
 * ```html
 * <wire-loom [wlCollab]="doc" [collabAwareness]="awareness"><wl-collab-presence /></wire-loom>
 * ```
 */
@Component({
  selector: 'wl-collab-presence',
  imports: [WlPortal],
  template: `
    <ng-container *wlPortal="'viewport-front'">
      <div class="wl-collab" aria-hidden="true" style="position: absolute; top: 0; left: 0; pointer-events: none">
        @for (shown of selections(); track shown.clientId) {
          <svg
            class="wl-collab-selection"
            width="1"
            height="1"
            style="position: absolute; top: 0; left: 0; overflow: visible; pointer-events: none"
          >
            <path fill="none" stroke="#fff" [attr.stroke-width]="4 / zoom()" [attr.d]="shown.path" />
            <path fill="none" [attr.stroke]="shown.color" [attr.stroke-width]="2 / zoom()" [attr.d]="shown.path" />
          </svg>
        }
        @for (shown of cursors(); track shown.clientId) {
          <div
            class="wl-collab-cursor"
            style="position: absolute; top: 0; left: 0; transform-origin: 0 0; pointer-events: none"
            [style.transform]="shown.at + ' scale(' + 1 / zoom() + ')'"
          >
            <svg width="16" height="22" viewBox="-1 -1 16 22" style="position: absolute; top: -1px; left: -1px">
              <path
                d="M0 0V16.5L4.4 12.6L7.3 19L10.2 17.7L7.4 11.4L13 11Z"
                stroke="#fff"
                stroke-width="1.5"
                stroke-linejoin="round"
                [attr.fill]="shown.color"
              />
            </svg>
            @if (shown.name) {
              <bdi
                class="wl-collab-name"
                style="
                  position: absolute;
                  top: 18px;
                  left: 10px;
                  padding: 1px 6px;
                  border-radius: 4px;
                  font: 12px/1.4 system-ui, sans-serif;
                  white-space: nowrap;
                "
                [style.background-color]="shown.color"
                [style.color]="shown.text"
                >{{ shown.name }}</bdi
              >
            }
          </div>
        }
      </div>
    </ng-container>
  `,
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: none' },
})
export class CollabPresence {
  private readonly runtime = injectFlowRuntime();
  private readonly paths = Object.assign({}, edgePaths, ...injectExtensions(EDGE_PATHS)) as EdgePathMap;
  private readonly participants = injectCollab().participants;

  /** @internal For the template. */
  protected readonly zoom = computed(() => this.runtime.viewport.viewport().zoom);
  /** @internal For the template. */
  protected readonly cursors = computed(() =>
    this.participants().flatMap(({ clientId, name, color, cursor }) =>
      cursor
        ? [
            {
              clientId,
              name,
              color,
              text: textOn(color),
              at: `translate(${String(cursor.x)}px, ${String(cursor.y)}px)`,
            },
          ]
        : [],
    ),
  );
  /** @internal For the template. */
  protected readonly selections = computed(() =>
    this.participants().flatMap(({ clientId, color, selection }) => {
      const path = [
        ...selection.nodes.map((id) => this.frameOf(id)),
        ...selection.edges.map((id) => this.lineOf(id)),
      ].join('');
      return path ? [{ clientId, color, path }] : [];
    }),
  );

  /** The frame around a node, `''` when it is not there or not shown. */
  private frameOf(id: string): string {
    const { nodes } = this.runtime;
    const geometry = nodes.geometry(id);
    if (!geometry || nodes.node(id)?.hidden) return '';
    const { x, y, x2, y2 } = geometry.bounds;
    return `M${String(x)},${String(y)}H${String(x2)}V${String(y2)}H${String(x)}Z`;
  }

  /** The line of an edge, as its type draws it. A component may draw another one. */
  private lineOf(id: string): string {
    const { edges } = this.runtime;
    const edge = edges.edge(id);
    const endpoints = edges.endpoints(id);
    if (!edge || !endpoints || edge.hidden) return '';
    const { type = 'default', pathOptions } = edge;
    const own = Object.hasOwn(this.paths, type) ? this.paths[type] : undefined;
    return (own ?? edgePaths.default)({ ...endpoints, ...pathOptions })[0];
  }
}
