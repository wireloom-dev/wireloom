import { Component, computed, input, signal } from '@angular/core';
import {
  BaseEdge,
  Handle,
  Wireloom,
  getBezierPath,
  injectEdgeContext,
  injectNodeContext,
  type Edge,
  type Node,
} from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { EdgeToolbar } from '@wireloom/core/edge-toolbar';
import { MiniMap } from '@wireloom/core/minimap';
import { NodeResizer } from '@wireloom/core/node-resizer';
import { NodeToolbar } from '@wireloom/core/node-toolbar';
import { frame, handle } from '../graph';

/** A button that counts its clicks. */
@Component({
  selector: 'app-press',
  template: `<button type="button" (click)="presses.set(presses() + 1)">{{ name() }}: {{ presses() }}</button>`,
})
export class Press {
  readonly name = input.required<string>();
  protected readonly presses = signal(0);
}

/**
 * A node whose resizer waits, and what is in its toolbar. The toolbar itself is outside of the block, because a
 * trigger for hydration between a flow and a portal is not supported (ADR-0020).
 */
@Component({
  selector: 'app-part-by-part',
  imports: [Handle, NodeResizer, NodeToolbar, Press],
  template: `
    @defer (hydrate on interaction) {
      <wl-node-resizer minWidth="80" minHeight="30" />
    }
    <wl-node-toolbar [isVisible]="true">
      @defer (hydrate on interaction) {
        <app-press [name]="'Tool of ' + node.id()" />
      }
    </wl-node-toolbar>
    <wl-handle type="target" position="left" />
    {{ node.id() }}
    <wl-handle type="source" position="right" />
  `,
  host: { class: 'card' },
})
class PartNode {
  protected readonly node = injectNodeContext();
}

/** An edge with a toolbar whose content waits. */
@Component({
  selector: 'g[appPartEdge]',
  imports: [BaseEdge, EdgeToolbar, Press],
  template: `
    <svg:g wlBaseEdge [path]="path().line" />
    <wl-edge-toolbar [isVisible]="true" [x]="path().x" [y]="path().y">
      @defer (hydrate on interaction) {
        <app-press [name]="'Tool of ' + edge.id()" />
      }
    </wl-edge-toolbar>
  `,
})
class PartEdge {
  protected readonly edge = injectEdgeContext();
  protected readonly path = computed(() => {
    const [line, x, y] = getBezierPath({
      sourceX: this.edge.sourceX(),
      sourceY: this.edge.sourceY(),
      sourcePosition: this.edge.sourcePosition(),
      targetX: this.edge.targetX(),
      targetY: this.edge.targetY(),
      targetPosition: this.edge.targetPosition(),
    });
    return { line, x, y };
  });
}

const [width, height] = [160, 60];
const size = {
  type: 'part',
  data: {},
  width,
  height,
  handles: [handle('target', 'left', width, height, 0), handle('source', 'right', width, height, 0)],
};

/** A flow that hydrates at once, while each additional component in it waits for somebody. */
@Component({
  selector: 'app-deferred-parts',
  imports: [Background, Controls, MiniMap, Wireloom],
  template: `
    <div class="frame">
      <wire-loom
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="{ part: PartNode }"
        [edgeTypes]="{ part: PartEdge }"
        [width]="frame.width"
        [height]="frame.height"
        fitView
        (paneClick)="heard.set(heard() + ' pane')"
      >
        @defer (hydrate when background()) {
          <wl-background variant="lines" />
        }
        @defer (hydrate on interaction) {
          <wl-controls />
        }
        @defer (hydrate on interaction) {
          <wl-minimap pannable zoomable (minimapClick)="heard.set(heard() + ' minimap')" />
        }
      </wire-loom>
    </div>
    <button type="button" (click)="background.set(true)">Hydrate the background</button>
    <output>heard:{{ heard() }}</output>
  `,
})
export class DeferredParts {
  protected readonly frame = frame;
  protected readonly PartNode = PartNode;
  protected readonly PartEdge = PartEdge;
  protected readonly background = signal(false);
  protected readonly heard = signal('');
  protected readonly nodes = signal<Node[]>([
    { ...size, id: 'a', position: { x: 0, y: 0 } },
    { ...size, id: 'b', position: { x: 340, y: 120 } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'a-b', source: 'a', target: 'b', type: 'part' }]);
}
