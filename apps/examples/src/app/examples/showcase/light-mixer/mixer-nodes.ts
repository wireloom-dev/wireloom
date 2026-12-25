import { Component, ElementRef, DestroyRef, afterNextRender, inject, input, viewChild } from '@angular/core';
import { Handle, WlNoDrag, WlNoKey, injectFlow } from '@wireloom/core';
import { Mixer, type MixerNode } from './mixer';

/** The picture of a node, in few pixels: the browser makes it smooth. */
@Component({
  selector: 'app-mixer-picture',
  template: `<canvas
    #canvas
    [attr.width]="width()"
    [attr.height]="height()"
    role="img"
    [attr.aria-label]="label()"
  ></canvas>`,
})
export class Picture {
  readonly of = input.required<string>();
  readonly label = input.required<string>();
  readonly width = input(64);
  readonly height = input(34);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    const mixer = inject(Mixer);
    const destroyed = inject(DestroyRef);
    afterNextRender(() => destroyed.onDestroy(mixer.show(this.canvas().nativeElement, this.of())));
  }
}

@Component({
  selector: 'app-dye-node',
  imports: [Handle, WlNoDrag, WlNoKey],
  template: `
    <label class="card" [style.--dye]="data().color">
      <span class="lamp"></span>
      <input
        #color
        type="color"
        aria-label="Color"
        wlNoDrag
        wlNoKey
        [value]="data().color"
        (input)="dye(color.value)"
      />
      {{ data().color }}
    </label>
    <wl-handle type="source" position="right" [style.--dye]="data().color" />
  `,
})
export class DyeNode {
  readonly id = input.required<string>();
  readonly data = input.required<{ color: string }>();
  private readonly flow = injectFlow<MixerNode>();

  protected dye(color: string): void {
    this.flow.updateNodeData(this.id(), { color });
  }
}

@Component({
  selector: 'app-waves-node',
  imports: [Handle, Picture, WlNoDrag, WlNoKey],
  template: `
    <div class="card">
      <header><i></i>Waves</header>
      <app-mixer-picture [of]="id()" label="The two inputs in waves" />
      <label>
        How many
        <input
          #count
          type="range"
          min="0.5"
          max="6"
          step="0.1"
          wlNoDrag
          wlNoKey
          [value]="data().count"
          (input)="set({ count: +count.value })"
        />
      </label>
      <label>
        How soft
        <input
          #soft
          type="range"
          min="0"
          max="1"
          step="0.02"
          wlNoDrag
          wlNoKey
          [value]="data().soft"
          (input)="set({ soft: +soft.value })"
        />
      </label>
    </div>
    <wl-handle type="target" id="a" position="left" style="top: 34%" />
    <wl-handle type="target" id="b" position="left" style="top: 70%" />
    <wl-handle type="source" position="right" />
  `,
})
export class WavesNode {
  readonly id = input.required<string>();
  readonly data = input.required<{ count: number; soft: number }>();
  private readonly flow = injectFlow<MixerNode>();

  protected set(data: Partial<{ count: number; soft: number }>): void {
    this.flow.updateNodeData(this.id(), data);
  }
}

@Component({
  selector: 'app-swirl-node',
  imports: [Handle, Picture, WlNoDrag, WlNoKey],
  template: `
    <div class="card">
      <header><i></i>Swirl</header>
      <app-mixer-picture [of]="id()" label="The input, stirred" />
      <label>
        Stir
        <input
          #turn
          type="range"
          min="-2"
          max="2"
          step="0.05"
          wlNoDrag
          wlNoKey
          [value]="data().turn"
          (input)="stir(+turn.value)"
        />
      </label>
    </div>
    <wl-handle type="target" id="a" position="left" />
    <wl-handle type="source" position="right" />
  `,
})
export class SwirlNode {
  readonly id = input.required<string>();
  readonly data = input.required<{ turn: number }>();
  private readonly flow = injectFlow<MixerNode>();

  protected stir(turn: number): void {
    this.flow.updateNodeData(this.id(), { turn });
  }
}

@Component({
  selector: 'app-screen-node',
  imports: [Handle, Picture],
  template: `
    <app-mixer-picture [of]="id()" label="The finished light" [width]="150" [height]="112" />
    <wl-handle type="target" id="a" position="left" />
  `,
})
export class ScreenNode {
  readonly id = input.required<string>();
}
