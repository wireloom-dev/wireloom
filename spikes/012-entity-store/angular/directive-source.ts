// The directive source: an entity is the inputs and models of a directive in the application's template.
import { computed, DestroyRef, Directive, inject, input, model, type OnChanges, type OnInit } from '@angular/core';
import type { Node, XY } from '../store/model';
import { SignalPerEntityStore, type NodeSource } from '../store/signal-per-entity';
import { STORE } from './canvas';

@Directive({
  selector: '[appFlow]',
  exportAs: 'appFlow',
  providers: [{ provide: STORE, useFactory: () => inject(DeclaredFlow).store }],
})
export class DeclaredFlow {
  readonly store = new SignalPerEntityStore();
  /** The order in which directives came and went. */
  readonly lifecycle: string[] = [];
  private readonly claimants = new Map<string, NodeSource[]>();

  /** The first directive of an id is its source; the others wait for it to go. */
  register(id: string, source: NodeSource): void {
    this.lifecycle.push(`add node ${id}`);
    const queue = this.claimants.get(id);
    if (queue) queue.push(source);
    else {
      this.claimants.set(id, [source]);
      this.store.attach(id, source);
    }
  }

  unregister(id: string, source: NodeSource): void {
    this.lifecycle.push(`remove node ${id}`);
    const queue = this.claimants.get(id) ?? [];
    const at = queue.indexOf(source);
    if (at < 0) return;
    queue.splice(at, 1);
    if (at === 0) {
      this.store.detach(id);
      if (queue[0]) this.store.attach(id, queue[0]);
    }
    if (queue.length === 0) this.claimants.delete(id);
  }

  /** To be reported after rendering, not on registration: a replacement is briefly a duplicate. */
  duplicateIds(): string[] {
    return [...this.claimants].filter(([, queue]) => queue.length > 1).map(([id]) => id);
  }
}

@Directive({ selector: '[appNode]', exportAs: 'appNode' })
export class DeclaredNode implements NodeSource, OnChanges {
  readonly id = input.required<string>();
  readonly position = model.required<XY>();
  readonly selected = model(false);
  readonly parentId = input<string | undefined>(undefined);
  readonly read = computed<Node>(() => ({
    id: this.id(),
    position: this.position(),
    selected: this.selected(),
    parentId: this.parentId(),
  }));
  private readonly flow = inject(DeclaredFlow);
  private registered: string | undefined;

  constructor() {
    // A local `set` (the flow's, or the application's through a template reference) does not pass
    // `ngOnChanges`; the model's own emission covers it. No effect per entity.
    const moved = (): void => {
      if (this.registered !== undefined) this.flow.store.sourceChanged(this.registered);
    };
    this.position.subscribe(moved);
    this.selected.subscribe(moved);
    inject(DestroyRef).onDestroy(() => {
      this.release();
    });
  }

  ngOnChanges(): void {
    if (this.registered === this.id()) {
      this.flow.store.sourceChanged(this.registered);
      return;
    }
    this.release();
    this.registered = this.id();
    this.flow.register(this.registered, this);
  }

  /** The flow applies a change by setting the models, which the application sees as a two-way binding. */
  apply(next: Node): void {
    if (next.position !== this.position()) this.position.set(next.position);
    if (!!next.selected !== this.selected()) this.selected.set(!!next.selected);
  }

  private release(): void {
    if (this.registered !== undefined) this.flow.unregister(this.registered, this);
    this.registered = undefined;
  }
}

@Directive({ selector: '[appEdge]', exportAs: 'appEdge' })
export class DeclaredEdge implements OnChanges, OnInit {
  readonly id = input.required<string>();
  readonly source = input.required<string>();
  readonly target = input.required<string>();
  private readonly flow = inject(DeclaredFlow);
  readonly path = computed(() => {
    const e = this.flow.store.endpoints(this.id());
    return e ? `M${String(e.sx)},${String(e.sy)}L${String(e.tx)},${String(e.ty)}` : '';
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.flow.lifecycle.push(`remove edge ${this.id()}`);
      this.flow.store.dropEdge(this.id());
    });
  }

  ngOnInit(): void {
    this.flow.lifecycle.push(`add edge ${this.id()}`);
  }

  ngOnChanges(): void {
    this.flow.store.placeEdge({ id: this.id(), source: this.source(), target: this.target() });
  }
}
