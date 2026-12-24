import {
  Directive,
  ElementRef,
  Injector,
  TemplateRef,
  ViewContainerRef,
  afterNextRender,
  inject,
  input,
  inputBinding,
  reflectComponentType,
  type OnChanges,
  type Type,
} from '@angular/core';
import {
  FlowDiagnostics,
  EDGE_CONTEXT,
  injectEdgeContext,
  type EdgeContext,
  type EdgeProps,
  type EdgeTemplateContext,
} from '@wireloom/primitives';
import { checkEdgeComponent, findHtmlElements, htmlElementProblem } from './edge-diagnostics';

/** Set by Angular: `false` in a production build, where everything behind it is left out. */
declare const ngDevMode: unknown;

/** The names of upstream's `EdgeProps`: the inputs that are set, and the context of a template. */
const props: ReadonlySet<string> = new Set(
  Object.keys({
    id: true,
    type: true,
    source: true,
    target: true,
    sourceHandleId: true,
    targetHandleId: true,
    data: true,
    selected: true,
    animated: true,
    selectable: true,
    deletable: true,
    sourceX: true,
    sourceY: true,
    targetX: true,
    targetY: true,
    sourcePosition: true,
    targetPosition: true,
    label: true,
    labelStyle: true,
    labelShowBg: true,
    labelBgStyle: true,
    labelBgPadding: true,
    labelBgBorderRadius: true,
    style: true,
    markerStart: true,
    markerEnd: true,
    pathOptions: true,
    interactionWidth: true,
  } satisfies Record<keyof EdgeProps, true>),
);

type PropSignals = Readonly<Record<string, () => unknown>>;

/** The inputs of a component that are properties of an edge. Only these are ever set. */
const inputsOf = new WeakMap<Type<unknown>, readonly string[]>();
function declaredProps(component: Type<unknown>): readonly string[] {
  let names = inputsOf.get(component);
  if (!names) {
    names = (reflectComponentType(component)?.inputs ?? [])
      .map(({ templateName }) => templateName)
      .filter((name) => props.has(name));
    inputsOf.set(component, names);
  }
  return names;
}

/** The context of a template: an object whose getters read the signals, so a view runs again only for what it reads. */
function templateContext(context: EdgeContext): EdgeTemplateContext {
  const signals = context as unknown as PropSignals;
  const values = {} as EdgeProps;
  for (const name of props) {
    Object.defineProperty(values, name, { enumerable: true, get: (): unknown => signals[name]?.() });
  }
  return Object.create(values, { $implicit: { value: values } }) as EdgeTemplateContext;
}

/**
 * Puts the component or the template of an edge type here, inside the `g` element of the edge. It is
 * made while the view is updated, which is what hydration needs (ADR-0019).
 */
@Directive({ selector: 'ng-container[wlKitEdgeView]' })
export class EdgeView implements OnChanges {
  private readonly container = inject(ViewContainerRef);
  private readonly injector = inject(Injector);
  private readonly context = injectEdgeContext();
  private readonly anchor = inject<ElementRef<Node>>(ElementRef);

  /** The template or the component. */
  readonly wlKitEdgeView = input.required<TemplateRef<unknown> | Type<unknown>>();

  ngOnChanges(): void {
    this.container.clear();
    const view = this.wlKitEdgeView();
    const { context } = this;
    if (view instanceof TemplateRef) {
      this.container.createEmbeddedView(view, templateContext(context), { injector: this.injector });
    } else {
      const signals = context as unknown as PropSignals;
      const bindings = declaredProps(view).map((name) => inputBinding(name, () => signals[name]?.()));
      this.container.createComponent(view, { bindings });
    }
    if (ngDevMode) checkView(view, this.anchor.nativeElement, this.injector);
  }
}

/**
 * Looks at what was rendered once. A report must not be made while a template runs. A function and
 * not a method, so that a production build leaves it out.
 */
function checkView(view: TemplateRef<unknown> | Type<unknown>, anchor: Node, injector: Injector): void {
  const diagnostics = injector.get(FlowDiagnostics);
  const { type } = injector.get(EDGE_CONTEXT);
  afterNextRender(
    () => {
      const problems = view instanceof TemplateRef ? [] : checkEdgeComponent(view, props);
      for (const element of anchor.parentElement ? findHtmlElements(anchor.parentElement) : []) {
        problems.push(htmlElementProblem(element, type() ?? 'default'));
      }
      for (const [code, message] of problems) diagnostics.report(code, message);
    },
    { injector },
  );
}
