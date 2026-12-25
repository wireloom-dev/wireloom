import { Component, effect, input } from '@angular/core';
import { easeLinear, injectNodeAnimation, type NodeTarget } from '@wireloom/plugins/animation';
import { JOURNEY } from '../shared/page';

export type Targets = readonly NodeTarget[];

/** Moves the nodes of the flow it is in, whenever it gets other targets. */
@Component({ selector: 'app-animation', template: '' })
export class Animation {
  readonly targets = input.required<Targets>();

  constructor() {
    const animation = injectNodeAnimation();
    effect(() => {
      void animation.animateNodes(this.targets(), { duration: JOURNEY, ease: easeLinear });
    });
  }
}
