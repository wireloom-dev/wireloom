import { NgComponentOutlet } from '@angular/common';
import { Component, InjectionToken, computed, inject, input, type Signal, type Type } from '@angular/core';
import { PortalOutlet, PortalRegistry } from './portals';

export interface NodeModel {
  readonly id: string;
  readonly label: Signal<string>;
  readonly type: Type<unknown>;
}

export interface EdgeModel {
  readonly id: string;
  readonly type: Type<unknown>;
}

export interface NodeContext {
  readonly id: Signal<string>;
  readonly label: Signal<string>;
}

export interface EdgeContext {
  readonly id: Signal<string>;
}

export const NODE_CONTEXT = new InjectionToken<NodeContext>('node context');
export const EDGE_CONTEXT = new InjectionToken<EdgeContext>('edge context');

export const injectNodeContext = (): NodeContext => inject(NODE_CONTEXT);
export const injectEdgeContext = (): EdgeContext => inject(EDGE_CONTEXT);

/** Provides the node context and creates the custom node through a view container. */
@Component({
  selector: 'div[wlNodeWrapper]',
  imports: [NgComponentOutlet],
  host: { class: 'node', '[attr.data-id]': 'wlNodeWrapper().id' },
  providers: [
    {
      provide: NODE_CONTEXT,
      useFactory: (): NodeContext => {
        const wrapper = inject(NodeWrapper);
        return {
          id: computed(() => wrapper.wlNodeWrapper().id),
          label: computed(() => wrapper.wlNodeWrapper().label()),
        };
      },
    },
  ],
  template: `<ng-container *ngComponentOutlet="wlNodeWrapper().type" />`,
})
export class NodeWrapper {
  readonly wlNodeWrapper = input.required<NodeModel>();
}

/** The same for edges; the anchor sits directly inside an SVG `g` element (ADR-0004). */
@Component({
  selector: 'g[wlEdgeWrapper]',
  imports: [NgComponentOutlet],
  host: { class: 'edge', '[attr.data-id]': 'wlEdgeWrapper().id' },
  providers: [
    {
      provide: EDGE_CONTEXT,
      useFactory: (): EdgeContext => {
        const wrapper = inject(EdgeWrapper);
        return { id: computed(() => wrapper.wlEdgeWrapper().id) };
      },
    },
  ],
  template: `<ng-container *ngComponentOutlet="wlEdgeWrapper().type" />`,
})
export class EdgeWrapper {
  readonly wlEdgeWrapper = input.required<EdgeModel>();
}

/** The layers of upstream, in its DOM order: the registry is scoped to this component. */
@Component({
  selector: 'wl-flow',
  imports: [PortalOutlet, NodeWrapper, EdgeWrapper],
  providers: [PortalRegistry],
  host: { class: 'flow' },
  template: `
    <div class="viewport">
      <div class="viewport-back" wlPortalOutlet="viewport-back"></div>
      <svg class="edges">
        @for (edge of edges(); track edge.id) {
          <svg:g [wlEdgeWrapper]="edge"></svg:g>
        }
      </svg>
      <div class="edge-labels" wlPortalOutlet="edge-labels"></div>
      <div class="nodes">
        @for (node of nodes(); track node.id) {
          <div [wlNodeWrapper]="node"></div>
        }
      </div>
      <div class="viewport-front" wlPortalOutlet="viewport-front"></div>
    </div>
    <div class="root" wlPortalOutlet="root"></div>
    <ng-content />
  `,
})
export class Flow {
  readonly nodes = input<readonly NodeModel[]>([]);
  readonly edges = input<readonly EdgeModel[]>([]);
}
