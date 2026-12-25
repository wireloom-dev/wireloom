// A net of knots and cords that shows what the library recalculates: each knot and each cord takes dye when its own
// signals run again, and no other one does.
import { DOCUMENT } from '@angular/common';
import { Component, Injectable, computed, effect, inject, linkedSignal, signal, untracked, type Signal } from '@angular/core';
import { Handle, Position, Wireloom, injectEdgeContext, injectNodeContext, type Edge, type Node } from '@wireloom/core';

const GAP = 76;
const KNOT = 18;

@Injectable()
export class Pull {
  /** Counts the pulls; a new one washes the dye out. */
  readonly round = signal(0);
  readonly knots = signal(0);
  readonly cords = signal(0);

  start(): void {
    this.round.update((round) => round + 1);
    this.knots.set(0);
    this.cords.set(0);
  }
}

/** Whether `value` has changed since the pull began. */
function injectDye(value: Signal<unknown>, count: 'knots' | 'cords'): Signal<boolean> {
  const pull = inject(Pull);
  const dyed = linkedSignal<number, boolean>({ source: pull.round, computation: () => false });
  let first = true;
  effect(() => {
    value();
    untracked(() => {
      if (!first && pull.round() > 0 && !dyed()) {
        dyed.set(true);
        pull[count].update((before) => before + 1);
      }
      first = false;
    });
  });
  return dyed.asReadonly();
}

@Component({
  selector: 'app-knot',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="top" [connectable]="false" />
    <wl-handle type="source" position="top" [connectable]="false" />
  `,
  host: { '[class.dyed]': 'dyed()' },
})
export class Knot {
  private readonly node = injectNodeContext();
  protected readonly dyed = injectDye(
    computed(() => `${String(this.node.positionAbsoluteX())} ${String(this.node.positionAbsoluteY())}`),
    'knots',
  );
}

@Component({
  selector: 'g[appCord]',
  template: `<svg:path [attr.d]="path()" />`,
  host: { class: 'cord', '[class.dyed]': 'dyed()' },
})
export class Cord {
  private readonly edge = injectEdgeContext();
  protected readonly dyed = injectDye(this.edge.endpoints, 'cords');

  protected path(): string {
    const { sourceX, sourceY, targetX, targetY } = this.edge.endpoints();
    const middle = `${String((sourceX + targetX) / 2)} ${String((sourceY + targetY) / 2 + Math.abs(targetX - sourceX) * 0.14)}`;
    return `M${String(sourceX)} ${String(sourceY)}Q${middle} ${String(targetX)} ${String(targetY)}`;
  }
}

const id = (column: number, row: number): string => `${String(column)}-${String(row)}`;

function net(columns: number, rows: number): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const middle = { position: Position.Top, x: KNOT / 2, y: KNOT / 2, width: 0, height: 0 };
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const source = id(column, row);
      nodes.push({
        id: source,
        type: 'knot',
        position: { x: column * GAP, y: row * GAP },
        width: KNOT,
        height: KNOT,
        data: {},
        handles: [
          { type: 'source', ...middle },
          { type: 'target', ...middle },
        ],
        ariaLabel: `Knot ${String(column + 1)}, row ${String(row + 1)}`,
      });
      if (column + 1 < columns) edges.push({ id: `${source}r`, type: 'cord', source, target: id(column + 1, row) });
      if (row + 1 < rows) edges.push({ id: `${source}d`, type: 'cord', source, target: id(column, row + 1) });
    }
  }
  return { nodes, edges };
}

@Component({
  selector: 'app-net',
  imports: [Wireloom],
  providers: [Pull],
  template: `
    <div class="net-flow">
      <wire-loom
        id="net"
        fitView
        [fitViewOptions]="{ padding: 0.06 }"
        [minZoom]="0.2"
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="nodeTypes"
        [edgeTypes]="edgeTypes"
        [nodeDragThreshold]="0"
        [edgesFocusable]="false"
        [panOnDrag]="false"
        [zoomOnScroll]="false"
        [zoomOnPinch]="false"
        [zoomOnDoubleClick]="false"
        [preventScrolling]="false"
        [autoPanOnNodeDrag]="false"
        [autoPanOnNodeFocus]="false"
        (nodeDragStart)="pull.start()"
      />
    </div>
    <p class="net-count" aria-live="polite">
      @if (pull.round() > 0) {
        <strong>{{ pull.knots() }}</strong> of {{ nodes().length }} knots and <strong>{{ pull.cords() }}</strong> of
        {{ edges().length }} cords were recalculated.
      } @else {
        {{ nodes().length }} knots, {{ edges().length }} cords. Drag a knot.
      }
    </p>
  `,
})
export class Net {
  protected readonly pull = inject(Pull);
  protected readonly nodeTypes = { knot: Knot };
  protected readonly edgeTypes = { cord: Cord };
  // The net is made in the browser only: it waits until somebody scrolls to it.
  private readonly narrow = (inject(DOCUMENT).defaultView?.innerWidth ?? 0) < 640;
  private readonly start = this.narrow ? net(6, 6) : net(15, 6);
  protected readonly nodes = signal(this.start.nodes);
  protected readonly edges = signal(this.start.edges);
}
