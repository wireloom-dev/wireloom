// The demo's custom types: three node and three edge components. `app.ts` has the template twins.
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { injectEdgeContext, injectNodeContext } from '../hosting/context';
import { WlNode } from '../hosting/declarative';
import type { Edge, Node } from '../hosting/model';

export type TitleNodeData = { title: string };
export type DemoNode =
  Node<TitleNodeData, 'title'> | Node<{ start: number }, 'counter'> | Node<TitleNodeData, 'card'>;
export type DemoEdge =
  Edge<Record<string, unknown>, 'straight'> | Edge<{ weight: number }, 'labelled'> | Edge<Record<string, unknown>, 'button'>;

export function line(e: { sourceX: number; sourceY: number; targetX: number; targetY: number }) {
  return `M ${e.sourceX} ${e.sourceY} L ${e.targetX} ${e.targetY}`;
}

/** Nested inside a node, fed by DI only. */
@Component({
  selector: 'app-badge',
  template: `<small class="badge">{{ node.id() }}</small>`,
})
export class Badge {
  protected readonly node = injectNodeContext();
}

@Component({
  selector: 'g[appEdgeDot]',
  host: { class: 'dot' },
  template: ``,
})
export class EdgeDot {
  protected readonly edge = injectEdgeContext();
}

/** `OnPush` (the Angular 22 default), data through inputs. */
@Component({
  selector: 'app-title-node',
  imports: [Badge],
  template: `<strong class="title">{{ data().title }}</strong>
    <em class="selected">{{ selected() }}</em>
    <app-badge />`,
})
export class TitleNode {
  readonly data = input.required<TitleNodeData>();
  readonly selected = input(false);
}

/** `Eager`, data through the context, local state changed by an event. */
@Component({
  selector: 'app-counter-node',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<button type="button" class="count" (click)="increment()">{{ count() }}</button>
    <span class="x">{{ node.positionAbsoluteX() }}</span>`,
})
export class CounterNode {
  protected readonly node = injectNodeContext<Node<{ start: number }, 'counter'>>();
  private readonly clicks = signal(0);
  protected readonly count = computed(() => this.node.data().start + this.clicks());

  protected increment(): void {
    this.clicks.update((n) => n + 1);
  }
}

/** A prop declared under another property name. */
@Component({
  selector: 'app-card-node',
  template: `<span class="title">{{ payload().title }}</span>`,
})
export class CardNode {
  readonly payload = input.required<TitleNodeData>({ alias: 'data' });
}

@Component({
  selector: 'g[appStraightEdge]',
  template: `<svg:path class="path" [attr.d]="d()" />`,
})
export class StraightEdge {
  readonly sourceX = input.required<number>();
  readonly sourceY = input.required<number>();
  readonly targetX = input.required<number>();
  readonly targetY = input.required<number>();
  protected readonly d = computed(() =>
    line({
      sourceX: this.sourceX(),
      sourceY: this.sourceY(),
      targetX: this.targetX(),
      targetY: this.targetY(),
    }),
  );
}

@Component({
  selector: 'g[appLabelledEdge]',
  imports: [EdgeDot],
  template: `<svg:path class="path" [attr.d]="d()" />
    <svg:text class="label" [attr.x]="edge.targetX()" [attr.y]="edge.targetY()">{{
      label()
    }}</svg:text>
    <svg:g appEdgeDot />`,
})
export class LabelledEdge {
  readonly label = input<string>();
  protected readonly edge = injectEdgeContext();
  protected readonly d = computed(() =>
    line({
      sourceX: this.edge.sourceX(),
      sourceY: this.edge.sourceY(),
      targetX: this.edge.targetX(),
      targetY: this.edge.targetY(),
    }),
  );
}

@Component({
  selector: 'g[appButtonEdge]',
  template: `<svg:g class="button" (click)="press()">
    <circle r="6" [attr.cx]="edge.sourceX()" [attr.cy]="edge.sourceY()" />
    <text [attr.x]="edge.sourceX()" [attr.y]="edge.sourceY()">{{ presses() }}</text>
  </svg:g>`,
})
export class ButtonEdge {
  protected readonly edge = injectEdgeContext();
  protected readonly presses = signal(0);

  protected press(): void {
    this.presses.update((n) => n + 1);
  }
}

/** Declarative mode: the application's component is the node element. */
@Component({
  selector: 'app-task-card',
  hostDirectives: [
    {
      directive: WlNode,
      inputs: ['id', 'position', 'selected'],
      outputs: ['positionChange', 'selectedChange'],
    },
  ],
  imports: [Badge],
  template: `<span class="title">{{ title() }}</span>
    <button type="button" class="move" (click)="node.moveBy(10, 0)">move</button>
    <app-badge />`,
})
export class TaskCard {
  readonly title = input.required<string>();
  protected readonly node = inject(WlNode);
}
