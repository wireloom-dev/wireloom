import {
  createComponent,
  Directive,
  ElementRef,
  EnvironmentInjector,
  inject,
  Injector,
  input,
  inputBinding,
  isDevMode,
  reflectComponentType,
  TemplateRef,
  ViewContainerRef,
  type Binding,
  type ComponentRef,
  type OnChanges,
  type SimpleChanges,
  type Type,
} from '@angular/core';
import type { HostContext } from './context';
import { checkComponent, DIAGNOSTICS, SVG_NAMESPACE } from './diagnostics';
import { EDGE_PROP_NAMES, NODE_PROP_NAMES } from './model';
import { asTemplateContext } from './templates';

export type HostTarget = Type<unknown> | TemplateRef<unknown>;

/** `insert` exists only to show what hydration does with it; the library uses `container`. */
export type HostStrategy = 'container' | 'insert';

const PROP_NAMES: Record<'node' | 'edge', readonly string[]> = {
  node: NODE_PROP_NAMES,
  edge: EDGE_PROP_NAMES,
};

const boundNames = new WeakMap<Type<unknown>, readonly string[]>();

/** The public names of the declared inputs that are props. Only these are ever bound. */
export function declaredProps(component: Type<unknown>, kind: 'node' | 'edge'): readonly string[] {
  let names = boundNames.get(component);
  if (!names) {
    names = (reflectComponentType(component)?.inputs ?? [])
      .map((entry) => entry.templateName)
      .filter((name) => PROP_NAMES[kind].includes(name));
    boundNames.set(component, names);
  }
  return names;
}

/** Puts a user's component or template at this anchor. */
@Directive({ selector: 'ng-container[spikeHost]' })
export class TypeHost implements OnChanges {
  readonly spikeHost = input.required<HostTarget>();
  readonly kind = input.required<'node' | 'edge'>();
  readonly context = input.required<HostContext<object>>();
  readonly strategy = input<HostStrategy>('container');

  private readonly container = inject(ViewContainerRef);
  private readonly injector = inject(Injector);
  private readonly environment = inject(EnvironmentInjector);
  private readonly report = inject(DIAGNOSTICS);

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['spikeHost']) return;
    this.container.clear();
    const target = this.spikeHost();
    if (target instanceof TemplateRef) {
      this.container.createEmbeddedView(target, asTemplateContext(this.context().values), {
        injector: this.injector,
      });
      return;
    }
    this.create(target);
  }

  private create(component: Type<unknown>): void {
    const kind = this.kind();
    const signals = this.context().signals as Record<string, () => unknown>;
    if (isDevMode() && !boundNames.has(component)) {
      checkComponent(component, kind, PROP_NAMES[kind]).forEach(this.report);
    }
    const bindings: Binding[] = declaredProps(component, kind).map((name) =>
      inputBinding(name, () => signals[name]?.()),
    );

    let ref: ComponentRef<unknown>;
    if (this.strategy() === 'insert') {
      ref = createComponent(component, {
        environmentInjector: this.environment,
        elementInjector: this.injector,
        bindings,
      });
      this.container.insert(ref.hostView);
    } else {
      ref = this.container.createComponent(component, { bindings });
    }

    const host = (ref.location as ElementRef<Element>).nativeElement;
    if (isDevMode() && kind === 'edge' && host.namespaceURI !== SVG_NAMESPACE) {
      this.report({
        code: 'wrong-namespace',
        message: `${component.name} was created outside the SVG namespace (${String(host.namespaceURI)}).`,
      });
    }
  }
}
