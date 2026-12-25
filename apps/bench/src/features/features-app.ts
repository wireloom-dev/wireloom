import { Component, InjectionToken, inject, signal } from '@angular/core';
import { Handle, WlNodeType, Wireloom, type Edge, type Node, type NodeTypes } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { WlHelperLines } from '@wireloom/plugins/helper-lines';
import { WlHistory } from '@wireloom/plugins/history';
import { WlLasso } from '@wireloom/plugins/lasso';
import { Animation, type Targets } from '../app/animation';
import { BenchNode } from '../app/node';
import { createPage, journeyFrom, moveAll, pageOptions } from '../shared/page';
import type { Feature } from './names';
import { ToolbarNode } from './toolbar-node';

export const FEATURE = new InjectionToken<Feature>('the feature of this page');

/** The page of `app/app.ts` with one opt-in feature, or with none. All of them are in the bundle either way. */
@Component({
  selector: 'app-root',
  imports: [Animation, Background, Controls, Handle, MiniMap, WlHelperLines, WlHistory, WlLasso, WlNodeType, Wireloom],
  template: `
    <div class="bench-toolbar">
      <button type="button" data-action="mount" (click)="mounted.set(!mounted())">Mount</button>
      <button type="button" data-action="move" (click)="move()">Move</button>
      <button type="button" data-action="animate" (click)="animate()">Animate</button>
    </div>
    <div class="bench-pane">
      @if (mounted()) {
        @switch (feature) {
          @case ('history') {
            <wire-loom
              wlHistory
              [(nodes)]="nodes"
              [(edges)]="edges"
              [nodeTypes]="nodeTypes"
              [defaultViewport]="viewport"
              minZoom="0.01"
            />
          }
          @case ('helper-lines') {
            <wire-loom
              wlHelperLines
              [(nodes)]="nodes"
              [(edges)]="edges"
              [nodeTypes]="nodeTypes"
              [defaultViewport]="viewport"
              minZoom="0.01"
            />
          }
          @case ('lasso') {
            <wire-loom
              wlLasso
              [(nodes)]="nodes"
              [(edges)]="edges"
              [nodeTypes]="nodeTypes"
              [defaultViewport]="viewport"
              minZoom="0.01"
            />
          }
          @case ('node-template') {
            <wire-loom [(nodes)]="nodes" [(edges)]="edges" [defaultViewport]="viewport" minZoom="0.01">
              <ng-template wlNodeType="bench" let-node>
                <div class="bench-node">
                  <wl-handle type="target" position="top" />
                  {{ node.data['label'] }}
                  <wl-handle type="source" position="bottom" />
                </div>
              </ng-template>
            </wire-loom>
          }
          @default {
            <wire-loom
              [(nodes)]="nodes"
              [(edges)]="edges"
              [nodeTypes]="nodeTypes"
              [defaultViewport]="viewport"
              [onlyRenderVisibleElements]="culled"
              minZoom="0.01"
            >
              @switch (feature) {
                @case ('background') {
                  <wl-background />
                }
                @case ('controls') {
                  <wl-controls />
                }
                @case ('minimap') {
                  <wl-minimap />
                }
              }
              @if (targets(); as targets) {
                <app-animation [targets]="targets" />
              }
            </wire-loom>
          }
        }
      }
    </div>
  `,
})
export class FeaturesApp {
  protected readonly feature = inject(FEATURE);
  private readonly options = pageOptions(location.search);
  private readonly page = createPage(this.options);
  protected readonly nodeTypes: NodeTypes = {
    bench: this.feature === 'node-toolbar' ? ToolbarNode : BenchNode,
  };
  protected readonly viewport = this.page.viewport;
  protected readonly culled = this.options.culled;
  protected readonly mounted = signal(false);
  protected readonly nodes = signal<Node[]>(this.page.documents[0].nodes);
  protected readonly edges = signal<Edge[]>(this.page.documents[0].edges.map((edge) => this.edgeOf(edge)));

  /** Where the nodes go. Until then nothing of the animation is made. */
  protected readonly targets = signal<Targets | undefined>(undefined);
  private away = false;

  protected move(): void {
    this.nodes.update((nodes) => moveAll(nodes, this.away));
    this.away = !this.away;
  }

  protected animate(): void {
    this.targets.set(this.nodes().map(({ id, position }) => ({ id, position: journeyFrom(position, this.away) })));
    this.away = !this.away;
  }

  private edgeOf(edge: Edge): Edge {
    if (this.feature === 'routing') return { ...edge, type: 'around' };
    return this.feature === 'animated-edges' ? { ...edge, animated: true } : edge;
  }
}
