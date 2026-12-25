import {
  Directive,
  Injector,
  TemplateRef,
  ViewContainerRef,
  effect,
  inject,
  input,
  inputBinding,
  reflectComponentType,
  type DoCheck,
  type Signal,
  type Type,
} from '@angular/core';
import { FlowDiagnostics, WlNodeView, type NodeContext, type NodeProps } from '@wireloom/primitives';

declare const ngDevMode: unknown;

/** Every property a custom node can declare as an input. The compiler checks that none is missing. */
const names = Object.keys({
  id: true,
  type: true,
  data: true,
  selected: true,
  dragging: true,
  draggable: true,
  selectable: true,
  isConnectable: true,
  deletable: true,
  positionAbsoluteX: true,
  positionAbsoluteY: true,
  width: true,
  height: true,
  zIndex: true,
  parentId: true,
  sourcePosition: true,
  targetPosition: true,
  dragHandle: true,
} satisfies Record<keyof NodeProps, true>) as (keyof NodeProps)[];

const isName = (name: string): name is keyof NodeProps => (names as string[]).includes(name);

interface DeclaredInputs {
  /** The ones that are properties of a node. */
  readonly bound: readonly (keyof NodeProps)[];
  /** The ones that are not. They are never set. */
  readonly unbound: readonly string[];
}

/** The inputs of each component. A class is looked at once. */
const declaredInputs = new WeakMap<Type<unknown>, DeclaredInputs>();

function inputsOf(component: Type<unknown>): DeclaredInputs {
  let inputs = declaredInputs.get(component);
  if (!inputs) {
    const declared = reflectComponentType(component)?.inputs.map(({ templateName }) => templateName) ?? [];
    inputs = { bound: declared.filter(isName), unbound: declared.filter((name) => !isName(name)) };
    declaredInputs.set(component, inputs);
  }
  return inputs;
}

/** The context of a node template: always the same object, whose getters read the signals of the node. */
class TemplateContext {
  constructor(readonly signals: NodeContext) {}

  get $implicit(): this {
    return this;
  }
}

for (const name of names) {
  Object.defineProperty(TemplateContext.prototype, name, {
    enumerable: true,
    get(this: TemplateContext): unknown {
      return this.signals[name]();
    },
  });
}

/**
 * Puts the component or the template of the application into a node.
 *
 * The view is made in the change detection that creates the node, by the container, because that is the only
 * way hydration finds the elements of the server again (ADR-0019, finding 4).
 */
@Directive({ selector: 'ng-container[wlKitNodeHost]' })
export class NodeHost implements DoCheck {
  private readonly container = inject(ViewContainerRef);
  private readonly injector = inject(Injector);
  private readonly view = inject(WlNodeView);

  /** What to show. */
  readonly wlKitNodeHost = input.required<TemplateRef<unknown> | Type<unknown>>();

  private shown: TemplateRef<unknown> | Type<unknown> | undefined;

  constructor() {
    if (ngDevMode) {
      const diagnostics = inject(FlowDiagnostics);
      effect(() => {
        const look = this.wlKitNodeHost();
        const unbound = look instanceof TemplateRef ? [] : inputsOf(look).unbound;
        if (unbound.length === 0) return;
        diagnostics.report(
          'unbound-input',
          `The node component ${(look as Type<unknown>).name} declares inputs that are not properties of a node, so ` +
            `they are never set: ${unbound.join(', ')}. Read them from \`data\`, or inject what the component needs.`,
        );
      });
    }
  }

  /** Shows it, instead of what was here before. Not `ngOnChanges`, for which Angular notes the input of every node. */
  ngDoCheck(): void {
    const look = this.wlKitNodeHost();
    if (look === this.shown) return;
    this.shown = look;
    this.container.clear();
    if (look instanceof TemplateRef) {
      this.container.createEmbeddedView(look, new TemplateContext(this.view.context), { injector: this.injector });
      return;
    }
    // The context is made only for a component that declares an input.
    const bindings = inputsOf(look).bound.map((name) => {
      const signals: Readonly<Record<keyof NodeProps, Signal<unknown>>> = this.view.context;
      return inputBinding(name, signals[name]);
    });
    this.container.createComponent(look, { bindings });
  }
}
