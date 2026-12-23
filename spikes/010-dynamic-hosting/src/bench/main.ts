// Cost of each hosting mechanism. Driven by `measure.mjs` against the production build.
import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChildren,
  effect,
  ElementRef,
  inject,
  InjectionToken,
  Injector,
  input,
  inputBinding,
  Renderer2,
  signal,
  viewChild,
  ViewContainerRef,
  type Type,
  type WritableSignal,
} from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { createNodeContext, injectNodeContext, NODE_CONTEXT } from '../hosting/context';
import { TypeHost, type HostTarget } from '../hosting/host';
import { toNodeProps, type Node } from '../hosting/model';
import { WlNodeType } from '../hosting/templates';

type Data = { title: string };
type Mode =
  'plain' | 'template' | 'context' | 'inputs' | 'inputs-eager' | 'host-binding' | 'host-effect';
interface Item {
  id: number;
  node: WritableSignal<Node<Data>>;
}

const BODY = `<strong>{{ data().title }}</strong><em>{{ selected() }}</em><span>{{ positionAbsoluteX() }}</span>`;

@Component({ selector: 'bench-inputs', template: BODY })
class InputsNode {
  readonly data = input.required<Data>();
  readonly selected = input(false);
  readonly positionAbsoluteX = input(0);
}

@Component({
  selector: 'bench-inputs-eager',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: BODY,
})
class EagerNode {
  readonly data = input.required<Data>();
  readonly selected = input(false);
  readonly positionAbsoluteX = input(0);
}

@Component({
  selector: 'bench-context',
  template: `<strong>{{ node.data().title }}</strong><em>{{ node.selected() }}</em><span>{{ node.positionAbsoluteX() }}</span>`,
})
class ContextNode {
  protected readonly node = injectNodeContext<Node<Data>>();
}

/** The wrapper reads its own node, so the list view does not depend on per-node data. */
@Component({
  selector: 'div[benchNode]',
  imports: [TypeHost],
  providers: [{ provide: NODE_CONTEXT, useFactory: () => inject(Wrapper).context.signals }],
  template: `<div [style.transform]="transform()">
    @if (target(); as type) {
      <ng-container [spikeHost]="type" kind="node" [context]="context" />
    } @else {
      <strong>{{ item().node().data.title }}</strong><em>{{ item().node().selected }}</em>
      <span>{{ item().node().position.x }}</span>
    }
  </div>`,
})
class Wrapper {
  readonly item = input.required<Item>();
  readonly target = input<HostTarget | null>(null);
  readonly context = createNodeContext(computed(() => toNodeProps(this.item().node())));
  protected readonly transform = computed(
    () => `translate(${this.item().node().position.x}px, 0px)`,
  );
}

/** As above, but the position is a host binding, which Angular evaluates in the list view. */
@Component({
  selector: 'div[benchHostBinding]',
  imports: [TypeHost],
  providers: [{ provide: NODE_CONTEXT, useFactory: () => inject(HostBindingWrapper).context.signals }],
  host: { '[style.transform]': 'transform()' },
  template: `<ng-container [spikeHost]="target()" kind="node" [context]="context" />`,
})
class HostBindingWrapper {
  readonly item = input.required<Item>();
  readonly target = input.required<HostTarget>();
  readonly context = createNodeContext(computed(() => toNodeProps(this.item().node())));
  protected readonly transform = computed(
    () => `translate(${this.item().node().position.x}px, 0px)`,
  );
}

/** As above, but an effect writes the host style, so only this view reads the position. */
@Component({
  selector: 'div[benchHostEffect]',
  imports: [TypeHost],
  providers: [{ provide: NODE_CONTEXT, useFactory: () => inject(HostEffectWrapper).context.signals }],
  template: `<ng-container [spikeHost]="target()" kind="node" [context]="context" />`,
})
class HostEffectWrapper {
  readonly item = input.required<Item>();
  readonly target = input.required<HostTarget>();
  readonly context = createNodeContext(computed(() => toNodeProps(this.item().node())));

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const renderer = inject(Renderer2);
    effect(() => {
      const { x } = this.item().node().position;
      renderer.setStyle(element, 'transform', `translate(${x}px, 0px)`);
    });
  }
}

@Component({
  selector: 'bench-list',
  imports: [Wrapper, HostBindingWrapper, HostEffectWrapper],
  template: `<i hidden>{{ probe() }}</i>
    @for (item of items(); track item.id) {
      @if (mode() === 'host-binding') {
        <div benchHostBinding [item]="item" [target]="context"></div>
      } @else if (mode() === 'host-effect') {
        <div benchHostEffect [item]="item" [target]="context"></div>
      } @else {
        <div benchNode [item]="item" [target]="target()"></div>
      }
    }`,
})
class List {
  readonly items = input<readonly Item[]>([]);
  readonly mode = input<Mode>('plain');
  private readonly templates = contentChildren(WlNodeType);
  protected readonly context = ContextNode;
  refreshes = 0;

  protected readonly target = computed<HostTarget | null>(() => {
    const classes: Partial<Record<Mode, Type<unknown>>> = {
      context: ContextNode,
      inputs: InputsNode,
      'inputs-eager': EagerNode,
    };
    if (this.mode() === 'template') return this.templates()[0]?.template ?? null;
    return classes[this.mode()] ?? null;
  });

  protected probe(): string {
    this.refreshes++;
    return '';
  }
}

@Component({
  selector: 'bench-root',
  imports: [List, WlNodeType],
  template: `<bench-list [items]="items()" [mode]="mode()">
      <ng-template wlNodeType="any" let-node>
        <strong>{{ node.data['title'] }}</strong><em>{{ node.selected }}</em>
        <span>{{ node.positionAbsoluteX }}</span>
      </ng-template>
    </bench-list>
    <ng-container #slot />`,
})
class Root {
  readonly items = signal<readonly Item[]>([]);
  readonly mode = signal<Mode>('plain');
  readonly list = viewChild.required(List);
  readonly slot = viewChild.required('slot', { read: ViewContainerRef });
}

function makeItems(count: number): Item[] {
  return Array.from({ length: count }, (_, id) => ({
    id,
    node: signal<Node<Data>>({
      id: `${id}`,
      type: 'any',
      position: { x: id, y: 0 },
      data: { title: `node ${id}` },
    }),
  }));
}

async function start(): Promise<void> {
  const app = await bootstrapApplication(Root, { providers: [] });
  const root = app.components[0]?.instance as Root;
  const ref = app.injector.get(ApplicationRef);
  // Two passes: a view marked dirty while the tree is being refreshed is visited in the next one.
  const flush = () => {
    ref.tick();
    ref.tick();
  };
  const TOKEN = new InjectionToken<object>('bench');
  const kept: Injector[] = [];

  const api = {
    mount(mode: Mode, count: number): number {
      root.mode.set(mode);
      flush();
      const items = makeItems(count);
      const from = performance.now();
      root.items.set(items);
      flush();
      return performance.now() - from;
    },
    unmount(): void {
      root.items.set([]);
      flush();
    },
    /** Moves `changed` nodes per frame, `frames` times. */
    update(changed: number, frames: number): { ms: number; listRefreshes: number } {
      const items = root.items().slice(0, changed);
      const list = root.list();
      const before = list.refreshes;
      // One timer around all frames: a single frame is below the timer's resolution.
      const from = performance.now();
      for (let frame = 0; frame < frames; frame++) {
        for (const item of items) {
          item.node.update((n) => ({ ...n, position: { x: n.position.x + 1, y: 0 } }));
        }
        flush();
      }
      const ms = (performance.now() - from) / frames;
      return { ms, listRefreshes: (list.refreshes - before) / frames };
    },
    injectors(count: number): void {
      for (let i = 0; i < count; i++) {
        kept.push(
          Injector.create({ providers: [{ provide: TOKEN, useValue: kept }], parent: app.injector }),
        );
        kept[i]?.get(TOKEN);
      }
    },
    /** What production does with a binding to an input that does not exist. */
    undeclared(): string {
      try {
        root.slot().createComponent(ContextNode, {
          injector: Injector.create({
            providers: [
              {
                provide: NODE_CONTEXT,
                useValue: createNodeContext(signal(toNodeProps((makeItems(1)[0] as Item).node()))).signals,
              },
            ],
            parent: app.injector,
          }),
          bindings: [inputBinding('nope', () => 1)],
        });
        flush();
        return 'no error';
      } catch (error) {
        return String(error);
      } finally {
        root.slot().clear();
      }
    },
  };
  Object.assign(window, { bench: api });
}

void start();
