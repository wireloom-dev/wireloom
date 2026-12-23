import { Component, PLATFORM_ID, inject, signal } from '@angular/core';
import { PlatformLocation, isPlatformBrowser } from '@angular/common';
import { Flow, injectEdgeContext, injectNodeContext, type EdgeModel, type NodeModel } from './flow';
import { Portal } from './portals';

/** Proves that node context resolves from inside portal content. */
@Component({
  selector: 'demo-node-badge',
  template: `<span class="badge">badge {{ node.id() }} {{ node.label() }}</span>`,
})
export class NodeBadge {
  protected readonly node = injectNodeContext();
}

@Component({ selector: 'demo-edge-badge', template: `<span class="badge">badge {{ edge.id() }}</span>` })
export class EdgeBadge {
  protected readonly edge = injectEdgeContext();
}

/** A custom node with a toolbar (root layer) and a label (a layer that precedes the nodes). */
@Component({
  selector: 'demo-node',
  imports: [Portal, NodeBadge],
  template: `
    <span class="body">{{ node.label() }}</span>
    <div *wlPortal="'root'" class="toolbar" [attr.data-owner]="node.id()">
      <button type="button" (click)="count.set(count() + 1)">{{ node.id() }} clicked {{ count() }}</button>
      <demo-node-badge />
    </div>
    <p *wlPortal="'edge-labels'" class="node-label" [attr.data-owner]="node.id()">from node {{ node.id() }}</p>
  `,
})
export class DemoNode {
  protected readonly node = injectNodeContext();
  protected readonly count = signal(0);
}

/** A custom edge: SVG path in place, HTML label in the edge label layer. */
@Component({
  selector: 'demo-edge',
  imports: [Portal, EdgeBadge],
  template: `
    <svg:path d="M0 0 L100 100" />
    <ng-template wlPortal="edge-labels">
      <div class="edge-label" [attr.data-owner]="edge.id()"><demo-edge-badge /> label {{ edge.id() }}</div>
    </ng-template>
  `,
})
export class DemoEdge {
  protected readonly edge = injectEdgeContext();
}

/** A node whose portal sits behind its own hydrate trigger: the case the design cannot cover. */
@Component({
  selector: 'demo-deferred-node',
  imports: [Portal],
  template: `
    @defer (hydrate on interaction) {
      <span class="body">{{ node.label() }}</span>
      <div *wlPortal="'root'" class="toolbar" [attr.data-owner]="node.id()">deferred {{ node.id() }}</div>
    }
  `,
})
export class DeferredNode {
  protected readonly node = injectNodeContext();
}

/** Content of the flow: its view is refreshed after the outlets, so it registers late. */
@Component({
  selector: 'demo-legend',
  imports: [Portal],
  template: `<div *wlPortal="'viewport-front'" class="legend">legend (declared after the outlet)</div>`,
})
export class Legend {}

const node = (id: string, type: NodeModel['type'] = DemoNode): NodeModel => ({ id, label: signal(`node ${id}`), type });
const edge = (id: string): EdgeModel => ({ id, type: DemoEdge });

@Component({
  selector: 'demo-graph',
  imports: [Flow, Portal, Legend],
  template: `
    <wl-flow [nodes]="nodes()" [edges]="edges()">
      @for (tag of tags; track tag) {
        <div *wlPortal="'viewport-back'" class="tag" [attr.data-owner]="tag">{{ tag }}</div>
      }
      <div *wlPortal="'viewport-back'" class="watermark">viewport back</div>
      <div *wlPortal="'viewport-back'" class="watermark-2">{{ note() }}</div>
      <demo-legend />
    </wl-flow>
    <button type="button" class="add" (click)="add()">add</button>
    <button type="button" class="remove" (click)="remove()">remove</button>
    <button type="button" class="rename" (click)="note.set('renamed')">rename</button>
  `,
})
export class Graph {
  private readonly search = new URLSearchParams(inject(PlatformLocation).search);
  private readonly mode = this.search.get('mode') ?? 'full';
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  /** `client-extra` breaks the timing rule on purpose: the client declares `x` before `a` in its first render. */
  protected readonly tags = this.mode !== 'client-extra' ? [] : this.browser ? ['x', 'a', 'b'] : ['a', 'b'];
  protected readonly note = signal('second watermark');
  protected readonly nodes = signal<readonly NodeModel[]>(
    this.mode === 'many'
      ? [node('1')]
      : this.mode === 'inner-defer'
        ? [node('1'), node('2', DeferredNode), node('3')]
        : [node('1'), node('2')],
  );
  protected readonly edges = signal<readonly EdgeModel[]>(
    Array.from({ length: this.mode === 'many' ? Number(this.search.get('n') ?? 1000) : 2 }, (_, i) =>
      edge(`e${i + 1}`),
    ),
  );

  protected add(): void {
    this.nodes.update((all) => [...all, node(`${all.length + 1}`)]);
  }

  protected remove(): void {
    this.nodes.update((all) => all.slice(1));
    this.edges.update((all) => all.slice(1));
  }
}

/** `ngSkipHydration` is only valid on a component host, so the flow sits below this one. */
@Component({ selector: 'demo-skip-host', imports: [Graph], template: `<demo-graph />` })
export class SkipHost {}

@Component({
  selector: 'app-root',
  imports: [Graph, SkipHost],
  template: `
    @switch (mode) {
      @case ('defer') {
        @defer (hydrate on interaction) {
          <demo-graph />
        } @placeholder {
          <p>placeholder</p>
        }
      }
      @case ('skip') {
        <demo-skip-host ngSkipHydration />
      }
      @default {
        <demo-graph />
      }
    }
  `,
})
export class App {
  protected readonly mode = new URLSearchParams(inject(PlatformLocation).search).get('mode') ?? 'full';
}
