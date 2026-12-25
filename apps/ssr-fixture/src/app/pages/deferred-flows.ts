import { Component, input, signal } from '@angular/core';
import { MarkerType, Wireloom, type Edge } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { MiniMap } from '@wireloom/core/minimap';
import { box, frame } from '../graph';

/** A flow with everything that refers to an id: a pattern, a marker, a name and descriptions. */
@Component({
  selector: 'app-one-of-many',
  imports: [Background, MiniMap, Wireloom],
  template: `
    <div class="frame">
      <wire-loom
        [id]="name()"
        [(nodes)]="nodes"
        [(edges)]="edges"
        [width]="frame.width"
        [height]="frame.height"
        fitView
      >
        <wl-background [variant]="variant()" />
        <wl-minimap />
      </wire-loom>
    </div>
  `,
})
class OneOfMany {
  readonly name = input.required<string>();
  readonly variant = input.required<'dots' | 'lines' | 'cross'>();
  protected readonly frame = frame;
  protected readonly nodes = signal([box('a', 0, 0), box('b', 260, 120)]);
  protected readonly edges = signal<Edge[]>([
    { id: 'a-b', source: 'a', target: 'b', markerEnd: { type: MarkerType.ArrowClosed } },
  ]);
}

/**
 * Flows that hydrate when somebody uses them, so not in the order in which the server made them. Each has an id for that
 * reason, as the comment of `id` asks: the numbers they get otherwise would be mixed up.
 */
@Component({
  selector: 'app-deferred-flows',
  imports: [OneOfMany],
  template: `
    @defer (hydrate on interaction) {
      <app-one-of-many data-testid="first" name="first" variant="dots" />
    }
    @defer (hydrate on interaction) {
      <app-one-of-many data-testid="second" name="second" variant="lines" />
    }
    <app-one-of-many data-testid="third" name="third" variant="cross" />
  `,
})
export class DeferredFlows {}
