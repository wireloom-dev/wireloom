// The three node types of the loom. They read and write the weaving, and know nothing of each other.
import { Component, computed, inject, input, signal } from '@angular/core';
import { Handle, Position, WlNoDrag, WlNoKey } from '@wireloom/core';
import { DRAFTS, DRAFT_SIZE } from './cloth';
import { CLOTH_INPUTS, Weaving, type BobbinNode } from './weaving';

@Component({
  selector: 'app-bobbin-node',
  imports: [Handle, WlNoDrag, WlNoKey],
  template: `
    <label class="yarn" [style.--yarn]="data().color" wlNoDrag wlNoKey [title]="'Dye the yarn: ' + data().name">
      <input
        #picker
        type="color"
        [attr.aria-label]="'Color of ' + data().name"
        [value]="data().color"
        (input)="weaving.dye(id(), picker.value)"
      />
      <svg viewBox="0 0 44 56" aria-hidden="true">
        <linearGradient [attr.id]="'round-' + id()">
          <stop offset="0" stop-color="#14041c" stop-opacity="0.62" />
          <stop offset="0.32" stop-color="#fff" stop-opacity="0.42" />
          <stop offset="0.5" stop-color="#fff" stop-opacity="0" />
          <stop offset="1" stop-color="#14041c" stop-opacity="0.66" />
        </linearGradient>
        <path class="wood" d="M4 3h36v7H4zM4 46h36v7H4z" />
        <path class="wound" d="M8 10h28q5 18 0 36H8q-5-18 0-36z" [attr.fill]="data().color" />
        <path class="turns" d="M6 17l33 4M5 24l34 4M5 31l34 4M6 38l32 4" />
        <path d="M8 10h28q5 18 0 36H8q-5-18 0-36z" [attr.fill]="'url(#round-' + id() + ')'" />
        <path d="M4 3h36v7H4zM4 46h36v7H4z" [attr.fill]="'url(#round-' + id() + ')'" />
      </svg>
    </label>
    <span class="name">{{ data().name }}</span>
    <wl-handle type="source" [position]="sourcePosition()" />
  `,
})
export class BobbinView {
  readonly id = input.required<string>();
  readonly data = input.required<BobbinNode['data']>();
  readonly sourcePosition = input<Position>(Position.Right);
  protected readonly weaving = inject(Weaving);
}

@Component({
  selector: 'app-draft-node',
  imports: [Handle, WlNoDrag, WlNoKey],
  template: `
    <span class="name">Draft</span>
    <div
      class="cells"
      role="group"
      aria-label="Lift plan, eight by eight. Arrow keys move, Space lifts a thread."
      wlNoDrag
      wlNoKey
      (keydown)="step($event)"
      (pointerup)="brush = undefined"
      (pointerleave)="brush = undefined"
    >
      @for (over of weaving.cells(); track $index) {
        <button
          type="button"
          [attr.aria-pressed]="over"
          [attr.aria-label]="'Row ' + (row($index) + 1) + ', thread ' + (($index % size) + 1)"
          [tabindex]="$index === active() ? 0 : -1"
          (focus)="active.set($index)"
          (pointerdown)="start($index, $event)"
          (pointerenter)="paint($index)"
          (click)="press($index, $event)"
        ></button>
      }
    </div>
    <div class="drafts" wlNoDrag wlNoKey>
      @for (choice of drafts; track choice.name) {
        <button type="button" [attr.aria-pressed]="choice.name === chosen()" (click)="weaving.paint(choice.draft)">
          {{ choice.name }}
        </button>
      }
    </div>
    <wl-handle type="source" [position]="sourcePosition()" />
  `,
})
export class DraftView {
  readonly sourcePosition = input<Position>(Position.Right);
  protected readonly weaving = inject(Weaving);
  protected readonly drafts = DRAFTS;
  protected readonly size = DRAFT_SIZE;
  /** The cell the Tab key reaches. */
  protected readonly active = signal(0);
  /** What the pointer paints while it is down. */
  protected brush: boolean | undefined;

  protected readonly chosen = computed(() => {
    const cells = this.weaving.cells();
    return DRAFTS.find(({ draft }) => draft.every((over, index) => over === cells[index]))?.name;
  });

  protected row(index: number): number {
    return Math.floor(index / DRAFT_SIZE);
  }

  protected start(index: number, event: PointerEvent): void {
    // A finger holds on to the cell it began on; let it go, so that it paints the others too.
    const cell = event.target;
    if (cell instanceof Element && cell.hasPointerCapture(event.pointerId)) cell.releasePointerCapture(event.pointerId);
    this.brush = !this.weaving.cells()[index];
    this.paint(index);
  }

  protected paint(index: number): void {
    if (this.brush !== undefined) this.set(index, this.brush);
  }

  /** The pointer has painted already; a click without one comes from a key or from assistive technology. */
  protected press(index: number, event: MouseEvent): void {
    if (event.detail === 0) this.set(index, !this.weaving.cells()[index]);
  }

  protected step(event: KeyboardEvent): void {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -DRAFT_SIZE, ArrowDown: DRAFT_SIZE }[event.key];
    if (by === undefined) return;
    event.preventDefault();
    const count = DRAFT_SIZE ** 2;
    const next = (this.active() + by + count) % count;
    this.active.set(next);
    const cell = (event.currentTarget as HTMLElement).children[next];
    if (cell instanceof HTMLElement) cell.focus();
  }

  private set(index: number, over: boolean): void {
    this.weaving.paint(this.weaving.cells().map((cell, at) => (at === index ? over : cell)));
  }
}

@Component({
  selector: 'app-cloth-node',
  imports: [Handle],
  template: `
    @if (weaving.cloth(); as cloth) {
      <!-- The same cloth behind it, out of focus: the light it throws. -->
      <div class="halo" [style.background-image]="cloth.image" [style.background-size.px]="cloth.width * 1.5"></div>
      <div class="cloth" [style.background-image]="cloth.image" [style.background-size.px]="cloth.width * 1.5"></div>
    } @else {
      <p class="bare">Nothing to weave yet. Pull a thread from a bobbin to the warp, and one to the weft.</p>
    }
    @for (into of inputs; track into.id) {
      <wl-handle
        type="target"
        [id]="into.id"
        [position]="targetPosition()"
        [style.top.%]="weaving.shape() === 'wide' ? into.at.wide * 100 : null"
        [style.left.%]="weaving.shape() === 'tall' ? into.at.tall * 100 : null"
      >
        <span class="tag">{{ into.label }}</span>
      </wl-handle>
    }
  `,
})
export class ClothView {
  readonly targetPosition = input<Position>(Position.Left);
  protected readonly weaving = inject(Weaving);
  protected readonly inputs = CLOTH_INPUTS;
}
