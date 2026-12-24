import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  BaseEdge,
  EdgeLabel,
  Wireloom,
  getStraightPath,
  injectEdgeContext,
  provideFlow,
  type Edge,
  type Viewport,
} from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { frame } from '../graph';
import { gridEdges, gridNodes } from '../grid';

/** An edge type as a component, with something in another layer. */
@Component({
  selector: 'g[appPlain]',
  imports: [BaseEdge, EdgeLabel],
  template: `
    <svg:g wlBaseEdge [path]="line()[0]" />
    <wl-edge-label [x]="line()[1]" [y]="line()[2]">{{ edge.id() }}</wl-edge-label>
  `,
})
class PlainEdge {
  protected readonly edge = injectEdgeContext();
  protected readonly line = () =>
    getStraightPath({
      sourceX: this.edge.sourceX(),
      sourceY: this.edge.sourceY(),
      targetX: this.edge.targetX(),
      targetY: this.edge.targetY(),
    });
}

/** What a page says about its flow, in the data of its route. */
export interface Culled {
  readonly sized?: boolean;
  readonly viewport?: Viewport;
  readonly bound?: Viewport;
  readonly fitView?: boolean;
  /** Whether the edges have a type of the application. */
  readonly custom?: boolean;
  /** Whether the background, the controls and the minimap are there. */
  readonly parts?: boolean;
}

/** A flow that is larger than its container and renders only what is in view. */
@Component({
  selector: 'app-culled',
  imports: [Background, Controls, MiniMap, Wireloom],
  template: `
    <div class="frame">
      <wire-loom
        onlyRenderVisibleElements
        [(nodes)]="nodes"
        [(edges)]="edges"
        [edgeTypes]="{ plain: PlainEdge }"
        [width]="how.sized ? frame.width : undefined"
        [height]="how.sized ? frame.height : undefined"
        [defaultViewport]="how.viewport"
        [viewport]="how.bound"
        [fitView]="how.fitView"
        minZoom="1"
      >
        @if (how.parts) {
          <wl-background />
          <wl-controls />
          <wl-minimap />
        }
      </wire-loom>
    </div>
  `,
})
export class CulledPage {
  protected readonly how: Culled = inject(ActivatedRoute).snapshot.data;
  protected readonly frame = frame;
  protected readonly PlainEdge = PlainEdge;
  protected readonly nodes = signal(gridNodes());
  protected readonly edges = signal<Edge[]>(
    gridEdges().map((edge) => (this.how.custom ? { ...edge, type: 'plain' } : edge)),
  );
}

/** The same below a provider. What belongs to the flow is then made before the flow has its inputs. */
@Component({ selector: 'app-provided', imports: [CulledPage], providers: [provideFlow()], template: '<app-culled />' })
export class ProvidedPage {}
