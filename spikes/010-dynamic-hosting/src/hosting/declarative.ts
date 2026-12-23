import { computed, Directive, inject, input, model } from '@angular/core';
import { createNodeContext, NODE_CONTEXT } from './context';
import { toNodeProps, type XY } from './model';
import { positionHost } from './position';

/** Declarative mode: whatever carries this directive is the node element. */
@Directive({
  selector: '[wlNode]',
  exportAs: 'wlNode',
  providers: [{ provide: NODE_CONTEXT, useFactory: () => inject(WlNode).context.signals }],
  host: {
    class: 'node',
    '[attr.data-testid]': '"wl__node-" + id()',
  },
})
export class WlNode {
  readonly id = input.required<string>();
  readonly position = model.required<XY>();
  readonly selected = model(false);
  readonly context = createNodeContext(
    computed(() =>
      toNodeProps({
        id: this.id(),
        type: 'declared',
        data: {},
        position: this.position(),
        selected: this.selected(),
      }),
    ),
  );

  constructor() {
    positionHost(() => this.position());
  }

  moveBy(dx: number, dy: number): void {
    this.position.update(({ x, y }) => ({ x: x + dx, y: y + dy }));
  }
}
