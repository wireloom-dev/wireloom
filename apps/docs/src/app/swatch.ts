import { Component, computed, input } from '@angular/core';
import { DRAFTS, weaveCloth } from './home/cloth';

export const DYES = ['#ffb84d', '#ff6b4f', '#35cfc9', '#ff8db1', '#a58bff'] as const;

/** The dye a sample is known by. */
export const dyeOf = (index: number): string => DYES[index % DYES.length] ?? DYES[0];

/** A piece of shot silk: two dyes and a draft, another one for each index. */
@Component({
  selector: 'app-swatch',
  template: '',
  host: {
    'aria-hidden': 'true',
    '[style.background-image]': 'cloth()?.image',
    '[style.background-size.px]': '(cloth()?.width ?? 0) * scale()',
  },
})
export class Swatch {
  readonly index = input.required<number>();
  readonly scale = input(1);

  protected readonly cloth = computed(() => {
    const index = this.index();
    const second = index + 1 + (Math.floor(index / DYES.length) % (DYES.length - 1));
    const draft = DRAFTS[(index * 5 + 3) % DRAFTS.length]?.draft ?? [];
    return weaveCloth(draft, [dyeOf(index)], [dyeOf(second)]);
  });
}
