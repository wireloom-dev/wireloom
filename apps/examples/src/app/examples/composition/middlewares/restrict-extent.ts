import { Component, input, signal } from '@angular/core';
import { injectChangeInterceptor, type NodeChange, type XYPosition } from '@wireloom/core';

/**
 * Keeps every node that is moved, added or replaced inside a range, while the box is ticked. An interceptor
 * sees each transaction before it is applied, and hands on what is to happen.
 */
@Component({
  selector: 'app-restrict-extent',
  template: `
    <label>
      <input #box type="checkbox" [checked]="enabled()" (change)="enabled.set(box.checked)" />
      {{ label() }}
    </label>
  `,
})
export class RestrictExtent {
  readonly label = input.required<string>();
  readonly minX = input(Number.NEGATIVE_INFINITY);
  readonly minY = input(Number.NEGATIVE_INFINITY);
  readonly maxX = input(Number.POSITIVE_INFINITY);
  readonly maxY = input(Number.POSITIVE_INFINITY);

  protected readonly enabled = signal(false);

  constructor() {
    injectChangeInterceptor((changes, next) => {
      next(
        this.enabled()
          ? { ...changes, nodeChanges: changes.nodeChanges.map((change) => this.restrict(change)) }
          : changes,
      );
    });
  }

  private restrict(change: NodeChange): NodeChange {
    if (change.type === 'position') {
      return change.position ? { ...change, position: this.clamp(change.position) } : change;
    }
    if (change.type === 'add' || change.type === 'replace') {
      return { ...change, item: { ...change.item, position: this.clamp(change.item.position) } };
    }
    if (change.type === 'update' && change.item.position) {
      return { ...change, item: { ...change.item, position: this.clamp(change.item.position) } };
    }
    return change;
  }

  private clamp({ x, y }: XYPosition): XYPosition {
    return {
      x: Math.min(Math.max(x, this.minX()), this.maxX()),
      y: Math.min(Math.max(y, this.minY()), this.maxY()),
    };
  }
}
