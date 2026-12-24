import { Component, ViewEncapsulation, computed } from '@angular/core';
import { BaseEdge } from '@wireloom/core';
import { edgePaths, type Edge } from '@wireloom/kernel';
import { injectEdgeContext } from '@wireloom/primitives';
import { WlAlongPath } from './wl-along-path';

/** What `AnimatedEdge` reads from the `data` of an edge. */
export interface AnimatedEdgeData extends Record<string, unknown> {
  /**
   * The line, one of the built-in edge types.
   *
   * @default 'default'
   */
  shape?: keyof typeof edgePaths;
  /**
   * Milliseconds the marker takes from the source to the target; 0 to stand still.
   *
   * @default 2000
   */
  duration?: number;
  /**
   * The radius of the marker.
   *
   * @default 4
   */
  radius?: number;
}

/**
 * An edge type with a marker that travels from the source to the target.
 *
 * The colour of the marker is the CSS variable `--wl-edge-marker-color`. For a marker of your own, write an edge
 * type with `[wlAlongPath]`.
 *
 * @example
 * ```ts
 * protected readonly edgeTypes = { animated: AnimatedEdge };
 * protected readonly edges = signal<Edge[]>([
 *   { id: 'ab', source: 'a', target: 'b', type: 'animated', data: { duration: 1500 } },
 * ]);
 * ```
 */
@Component({
  selector: 'g[wlAnimatedEdge]',
  imports: [BaseEdge, WlAlongPath],
  template: `
    <svg:g
      wlBaseEdge
      [path]="line()[0]"
      [labelX]="line()[1]"
      [labelY]="line()[2]"
      [pathStyle]="edge.style()"
      [label]="edge.label()"
      [labelStyle]="edge.labelStyle()"
      [labelShowBg]="edge.labelShowBg()"
      [labelBgStyle]="edge.labelBgStyle()"
      [labelBgPadding]="edge.labelBgPadding()"
      [labelBgBorderRadius]="edge.labelBgBorderRadius()"
      [markerStart]="edge.markerStart()"
      [markerEnd]="edge.markerEnd()"
      [interactionWidth]="edge.interactionWidth()"
    />
    <svg:circle
      class="wl-animated-edge__marker"
      style="fill: var(--wl-edge-marker-color, #1a73e8); pointer-events: none"
      [attr.r]="edge.data()?.radius ?? 4"
      [wlAlongPath]="line()[0]"
      [wlAlongDuration]="edge.data()?.duration"
    />
  `,
  encapsulation: ViewEncapsulation.None,
})
export class AnimatedEdge {
  /** The edge. */
  protected readonly edge = injectEdgeContext<Edge<AnimatedEdgeData>>();

  /** The path and the place of the label. */
  protected readonly line = computed(() =>
    edgePaths[this.edge.data()?.shape ?? 'default']({
      ...this.edge.pathOptions(),
      sourceX: this.edge.sourceX(),
      sourceY: this.edge.sourceY(),
      targetX: this.edge.targetX(),
      targetY: this.edge.targetY(),
      sourcePosition: this.edge.sourcePosition(),
      targetPosition: this.edge.targetPosition(),
    }),
  );
}
