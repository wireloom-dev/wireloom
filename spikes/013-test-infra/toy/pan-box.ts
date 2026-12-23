// The toy component every test layer is proven on: drag to pan, wheel to zoom, generic over its item.
import { Component, computed, input, output, signal } from '@angular/core';

@Component({
  selector: 'app-pan-box',
  template: `
    <div
      class="surface"
      style="width: 200px; height: 100px; touch-action: none; overflow: hidden"
      (pointerdown)="down($event)"
      (pointermove)="move($event)"
      (pointerup)="up()"
      (wheel)="wheel($event)"
    >
      <p class="content" style="display: inline-block" [style.transform]="transform()">{{ label()(item()) }}</p>
    </div>
  `,
})
export class PanBox<T> {
  readonly item = input.required<T>();
  readonly label = input<(item: T) => string>(String);
  readonly moved = output<T>();

  readonly offset = signal({ x: 0, y: 0 });
  readonly zoom = signal(1);
  /** `type:pointerType:isTrusted` of every input event, so a test can tell real input from synthetic. */
  readonly seen = signal<readonly string[]>([]);
  protected readonly transform = computed(
    () => `translate(${this.offset().x}px, ${this.offset().y}px) scale(${this.zoom()})`,
  );
  private from: { x: number; y: number } | null = null;

  protected down(event: PointerEvent): void {
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    this.from = { x: event.clientX - this.offset().x, y: event.clientY - this.offset().y };
    this.record(event, event.pointerType);
  }

  protected move(event: PointerEvent): void {
    if (this.from) this.offset.set({ x: event.clientX - this.from.x, y: event.clientY - this.from.y });
  }

  protected up(): void {
    if (this.from) this.moved.emit(this.item());
    this.from = null;
  }

  protected wheel(event: WheelEvent): void {
    event.preventDefault();
    this.zoom.update((zoom) => zoom * 2 ** (-event.deltaY * 0.002));
    this.record(event, 'wheel');
  }

  private record(event: Event, pointer: string): void {
    this.seen.update((seen) => [...seen, `${event.type}:${pointer}:${event.isTrusted}`]);
  }
}
