import { Injectable, computed, signal } from '@angular/core';

export type Channel = 'red' | 'green' | 'blue';

/** The three values, shared by the sliders, the edges and the output. */
@Injectable()
export class Channels {
  readonly values = signal<Readonly<Record<Channel, number>>>({ red: 100, green: 150, blue: 100 });
  readonly color = computed(() => {
    const { red, green, blue } = this.values();
    return `rgb(${String(red)}, ${String(green)}, ${String(blue)})`;
  });

  set(channel: Channel, value: number): void {
    this.values.update((values) => ({ ...values, [channel]: value }));
  }
}
