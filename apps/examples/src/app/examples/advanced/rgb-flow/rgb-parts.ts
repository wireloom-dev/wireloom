import { Component, computed, inject, input } from '@angular/core';
import { BaseEdge, Handle, getBezierPath, injectEdgeContext, type Edge } from '@wireloom/core';
import { Channels, type Channel } from './channels';

/** A slider for one channel. */
@Component({
  selector: 'app-channel-node',
  imports: [Handle],
  template: `
    <label class="nodrag">
      {{ data().color }}
      <input
        #slider
        type="range"
        min="0"
        max="255"
        [style.accent-color]="data().color"
        [value]="channels.values()[data().color]"
        (input)="channels.set(data().color, +slider.value)"
      />
    </label>
    <wl-handle type="source" position="right" [style.background-color]="data().color" />
  `,
  host: { class: 'card' },
})
export class ChannelNode {
  readonly data = input.required<{ color: Channel }>();
  protected readonly channels = inject(Channels);
}

/** The colour the three channels make. */
@Component({
  selector: 'app-mixed-node',
  imports: [Handle],
  template: `
    <output>{{ channels.color() }}</output>
    <wl-handle type="target" position="left" />
  `,
  host: { class: 'card mixed', '[style.background-color]': 'channels.color()' },
})
export class MixedNode {
  protected readonly channels = inject(Channels);
}

/** An edge in the colour of its channel, labelled with its value. */
@Component({
  selector: 'g[appRgbEdge]',
  imports: [BaseEdge],
  template: `<svg:g
    wlBaseEdge
    [path]="curve().path"
    [labelX]="curve().x"
    [labelY]="curve().y"
    [label]="value()"
    [pathStyle]="{ stroke: color(), strokeWidth: 3 }"
  />`,
})
export class RgbEdge {
  private readonly edge = injectEdgeContext<Edge<{ color: Channel }>>();
  private readonly channels = inject(Channels);

  protected readonly color = computed(() => this.edge.data()?.color ?? 'red');
  protected readonly value = computed(() => this.channels.values()[this.color()]);
  protected readonly curve = computed(() => {
    const [path, x, y] = getBezierPath({
      sourceX: this.edge.sourceX(),
      sourceY: this.edge.sourceY(),
      sourcePosition: this.edge.sourcePosition(),
      targetX: this.edge.targetX(),
      targetY: this.edge.targetY(),
      targetPosition: this.edge.targetPosition(),
    });
    return { path, x, y };
  });
}
