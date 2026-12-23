// Must NOT type-check: `run.mjs` fails if the template checker accepts any of these.
import { Component, signal } from '@angular/core';
import type { DemoEdge, DemoNode } from '../src/app/types';
import { WlEdgeType, WlNodeType } from '../src/hosting/templates';

@Component({
  selector: 'g[appUnprefixed]',
  template: `<path d="M0 0" />`,
})
export class Unprefixed {}

@Component({
  selector: 'app-negative',
  imports: [WlNodeType, WlEdgeType],
  template: `
    <ng-template wlNodeType="counter" [wlNodeTypeOf]="nodes()" let-node>
      {{ node.data.title }}
    </ng-template>
    <ng-template wlEdgeType="labelled" [wlEdgeTypeOf]="edges()" let-edge>
      {{ edge.data?.missing }}
    </ng-template>
  `,
})
export class Negative {
  readonly nodes = signal<DemoNode[]>([]);
  readonly edges = signal<DemoEdge[]>([]);
}
