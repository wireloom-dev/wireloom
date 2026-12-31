import { computed, signal, type Signal } from '@angular/core';
import { ElementTypes, type ElementType, type ElementTypeLists } from '../contracts';
import type { Unregister } from '../types';

/** The types of the last one that said some. */
export class DefaultElementTypes extends ElementTypes {
  private readonly connected = signal<readonly ElementTypeLists[]>([]);

  override readonly nodes: Signal<readonly ElementType[] | undefined> = computed(() =>
    this.connected().at(-1)?.nodes(),
  );
  override readonly edges: Signal<readonly ElementType[] | undefined> = computed(() =>
    this.connected().at(-1)?.edges(),
  );

  override connect(types: ElementTypeLists): Unregister {
    this.connected.update((all) => [...all, types]);
    return () => {
      this.connected.update((all) => all.filter((each) => each !== types));
    };
  }
}
