import {
  afterNextRender,
  Component,
  computed,
  contentChildren,
  ElementRef,
  inject,
  input,
  isDevMode,
  viewChild,
  type TemplateRef,
  type Type,
} from '@angular/core';
import { createEdgeContext, createNodeContext, EDGE_CONTEXT, NODE_CONTEXT } from './context';
import { DIAGNOSTICS, findForeignNamespace } from './diagnostics';
import { TypeHost, type HostStrategy, type HostTarget } from './host';
import { toEdgeProps, toNodeProps, type Edge, type EdgeProps, type Node } from './model';
import { positionHost } from './position';
import { WlEdgeType, WlNodeType } from './templates';

@Component({
  selector: 'div[spikeNode]',
  imports: [TypeHost],
  providers: [{ provide: NODE_CONTEXT, useFactory: () => inject(NodeWrapper).context.signals }],
  host: {
    class: 'node',
    '[attr.data-testid]': '"wl__node-" + node().id',
  },
  template: `<ng-container
    [spikeHost]="target()"
    kind="node"
    [context]="context"
    [strategy]="strategy()"
  />`,
})
export class NodeWrapper {
  readonly node = input.required<Node>();
  readonly target = input.required<HostTarget>();
  readonly strategy = input<HostStrategy>('container');
  readonly context = createNodeContext(computed(() => toNodeProps(this.node())));

  constructor() {
    positionHost(() => this.node().position);
  }
}

@Component({
  selector: 'svg[spikeEdge]',
  imports: [TypeHost],
  providers: [{ provide: EDGE_CONTEXT, useFactory: () => inject(EdgeWrapper).context.signals }],
  host: { class: 'edge-layer' },
  template: `<svg:g #group class="edge" [attr.data-testid]="'wl__edge-' + props().id">
    <ng-container [spikeHost]="target()" kind="edge" [context]="context" />
  </svg:g>`,
})
export class EdgeWrapper {
  readonly props = input.required<EdgeProps>();
  readonly target = input.required<HostTarget>();
  readonly context = createEdgeContext(this.props);
  private readonly group = viewChild.required<ElementRef<SVGGElement>>('group');

  constructor() {
    const report = inject(DIAGNOSTICS);
    if (!isDevMode()) return;
    afterNextRender(() => {
      for (const element of findForeignNamespace(this.group().nativeElement)) {
        report({
          code: 'wrong-namespace',
          message: `Edge "${this.props().id}" rendered <${element.localName}> outside the SVG namespace. Write <svg:${element.localName}> at the root of the template.`,
        });
      }
    });
  }
}

@Component({
  selector: 'spike-flow',
  imports: [NodeWrapper, EdgeWrapper],
  host: { class: 'flow' },
  template: `
    @for (edge of edgeProps(); track edge.id) {
      <svg spikeEdge [props]="edge" [target]="edgeTarget(edge.type)"></svg>
    }
    @for (node of nodes(); track node.id) {
      <div spikeNode [node]="node" [target]="nodeTarget(node.type)" [strategy]="strategy()"></div>
    }
  `,
})
export class Flow {
  readonly nodes = input<readonly Node[]>([]);
  readonly edges = input<readonly Edge[]>([]);
  readonly nodeTypes = input<Record<string, Type<unknown>>>({});
  readonly edgeTypes = input<Record<string, Type<unknown>>>({});
  readonly strategy = input<HostStrategy>('container');

  private readonly nodeTemplates = contentChildren<WlNodeType<Node>>(WlNodeType);
  private readonly edgeTemplates = contentChildren<WlEdgeType<Edge>>(WlEdgeType);
  private readonly report = inject(DIAGNOSTICS);
  private readonly unknown = new Set<string>();

  private readonly nodeRegistry = computed(() =>
    registry(this.nodeTypes(), this.nodeTemplates(), (entry) => entry.wlNodeType()),
  );
  private readonly edgeRegistry = computed(() =>
    registry(this.edgeTypes(), this.edgeTemplates(), (entry) => entry.wlEdgeType()),
  );

  protected readonly edgeProps = computed(() => {
    const byId = new Map(this.nodes().map((node) => [node.id, node]));
    return this.edges().map((edge) =>
      toEdgeProps(edge, byId.get(edge.source), byId.get(edge.target)),
    );
  });

  protected nodeTarget(type: string): HostTarget {
    return this.resolve(this.nodeRegistry(), type, 'node');
  }

  protected edgeTarget(type: string): HostTarget {
    return this.resolve(this.edgeRegistry(), type, 'edge');
  }

  private resolve(
    types: ReadonlyMap<string, HostTarget>,
    type: string,
    kind: 'node' | 'edge',
  ): HostTarget {
    const found = types.get(type);
    if (found) return found;
    const fallback = types.get('default');
    if (!fallback) throw new Error(`No ${kind} type "${type}" and no "default" ${kind} type.`);
    if (isDevMode() && !this.unknown.has(`${kind}:${type}`)) {
      this.unknown.add(`${kind}:${type}`);
      this.report({
        code: 'unknown-type',
        message: `Unknown ${kind} type "${type}", using "default".`,
      });
    }
    return fallback;
  }
}

/** A template declared in the flow wins over a class of the same name. */
function registry<T extends { template: TemplateRef<unknown> }>(
  classes: Record<string, Type<unknown>>,
  templates: readonly T[],
  nameOf: (entry: T) => string,
): ReadonlyMap<string, HostTarget> {
  const types = new Map<string, HostTarget>(Object.entries(classes));
  for (const entry of templates) types.set(nameOf(entry), entry.template);
  return types;
}
