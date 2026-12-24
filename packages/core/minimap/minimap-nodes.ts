import {
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  TemplateRef,
  ViewContainerRef,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  inputBinding,
  reflectComponentType,
  type OnChanges,
  type Signal,
  type Type,
} from '@angular/core';
import type { Node as FlowNode } from '@wireloom/kernel';
import { ElementRegistry, FlowDiagnostics, NodesState } from '@wireloom/primitives';
import { MINIMAP_NODE } from './minimap-gestures';
import type { MiniMapNodeContext, MiniMapNodeProps } from './minimap-node';

/** Set by Angular: `false` in a production build, where everything behind it is left out. */
declare const ngDevMode: unknown;

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/** What draws a node instead of the rectangle. */
export type MiniMapNodeLook = TemplateRef<MiniMapNodeContext> | Type<unknown>;

/** What a minimap says about its nodes. Each function and signal is read by the node that needs it. */
export interface MiniMapLook {
  readonly color: (node: FlowNode) => string | undefined;
  readonly strokeColor: (node: FlowNode) => string | undefined;
  readonly nodeClass: (node: FlowNode) => string | undefined;
  readonly strokeWidth: Signal<number | undefined>;
  readonly borderRadius: Signal<number>;
  readonly view: Signal<MiniMapNodeLook | undefined>;
}

type Props = Signal<MiniMapNodeProps | undefined>;

/** The inputs a `nodeComponent` may have. */
const names: ReadonlySet<string> = new Set(
  Object.keys({
    id: true,
    node: true,
    x: true,
    y: true,
    width: true,
    height: true,
    color: true,
    borderRadius: true,
    nodeClass: true,
    strokeColor: true,
    strokeWidth: true,
    shapeRendering: true,
    selected: true,
  } satisfies Record<keyof MiniMapNodeProps, true>),
);

const read = (props: Props, name: string): unknown => props()?.[name as keyof MiniMapNodeProps];

/** Getters that read the signal, so that the view of the template follows its node by itself. */
function templateContext(props: Props): MiniMapNodeContext {
  const context = {};
  for (const name of names)
    Object.defineProperty(context, name, { enumerable: true, get: (): unknown => read(props, name) });
  Object.defineProperty(context, '$implicit', { get: (): unknown => read(props, 'node') });
  return context as MiniMapNodeContext;
}

/**
 * Puts the component or the template of a node here, inside its `g` element, where a component with the
 * selector `g[...]` is SVG. It is made while the view is updated, which is what hydration needs (ADR-0019).
 */
@Directive({ selector: 'ng-container[wlKitMiniMapNodeView]' })
export class MiniMapNodeView implements OnChanges {
  private readonly container = inject(ViewContainerRef);
  private readonly injector = inject(Injector);
  private readonly anchor = inject<ElementRef<Node>>(ElementRef);

  /** The template or the component. */
  readonly wlKitMiniMapNodeView = input.required<MiniMapNodeLook>();

  /** What it gets. */
  readonly props = input.required<Props>();

  ngOnChanges(): void {
    this.container.clear();
    const view = this.wlKitMiniMapNodeView();
    const props = this.props();
    if (view instanceof TemplateRef) this.container.createEmbeddedView(view, templateContext(props));
    else {
      // An input the component does not declare must not be set.
      const bindings = (reflectComponentType(view)?.inputs ?? [])
        .filter(({ templateName }) => names.has(templateName))
        .map(({ templateName }) => inputBinding(templateName, () => read(props, templateName)));
      this.container.createComponent(view, { bindings });
    }
    if (ngDevMode) checkNamespace(this.anchor.nativeElement, this.injector);
  }
}

/** Reports what the browser does not draw. A function and not a method, so that a production build leaves it out. */
function checkNamespace(anchor: Node, injector: Injector): void {
  const diagnostics = injector.get(FlowDiagnostics);
  afterNextRender(
    () => {
      for (const { localName, namespaceURI } of anchor.parentElement?.children ?? []) {
        // The host of a component gets the namespace of its place, whatever its name is.
        if (namespaceURI === SVG_NAMESPACE && !localName.includes('-')) continue;
        diagnostics.report(
          'wrong-namespace',
          `A node of the minimap has a <${localName}>, which is no element of SVG, so it is not drawn. Write the elements of a template with the prefix, as in <svg:circle>, and give a component a selector for a "g" element, such as "g[appMiniMapNode]".`,
        );
      }
    },
    { injector },
  );
}

/** One node of the minimap. Only this view runs when its node changes. It is empty for a node that is not shown. */
@Component({
  selector: 'g[wlKitMiniMapNode]',
  imports: [MiniMapNodeView],
  template: `
    @if (props(); as node) {
      @if (look().view(); as view) {
        <ng-container [wlKitMiniMapNodeView]="view" [props]="props" />
      } @else {
        <svg:rect
          [class]="classes()"
          [attr.x]="node.x"
          [attr.y]="node.y"
          [attr.rx]="node.borderRadius"
          [attr.ry]="node.borderRadius"
          [attr.width]="node.width"
          [attr.height]="node.height"
          [attr.shape-rendering]="node.shapeRendering"
          [style.fill]="fill()"
          [style.stroke]="node.strokeColor"
          [style.stroke-width]="node.strokeWidth"
        />
      }
    }
  `,
  encapsulation: ViewEncapsulation.None,
})
export class MiniMapNodeShape {
  private readonly nodes = inject(NodesState);

  /** The node. */
  readonly id = input.required<string>();

  /** What the minimap says about its nodes. */
  readonly look = input.required<MiniMapLook>();

  protected readonly props = computed((): MiniMapNodeProps | undefined => {
    const id = this.id();
    const node = this.nodes.internalNode(id);
    const geometry = this.nodes.geometry(id);
    if (!node || node.hidden || !geometry) return undefined;
    const { positionAbsolute, dimensions } = geometry;
    if (dimensions.width === 0 || dimensions.height === 0) return undefined;
    const look = this.look();
    const { userNode } = node.internals;
    return {
      id,
      node,
      x: positionAbsolute.x,
      y: positionAbsolute.y,
      width: dimensions.width,
      height: dimensions.height,
      color: look.color(userNode),
      borderRadius: look.borderRadius(),
      nodeClass: look.nodeClass(userNode),
      strokeColor: look.strokeColor(userNode),
      strokeWidth: look.strokeWidth(),
      shapeRendering: 'crispEdges',
      selected: node.selected ?? false,
    };
  });

  protected readonly classes = computed(() => {
    const props = this.props();
    return ['angular-flow__minimap-node', props?.selected && 'selected', props?.nodeClass].filter(Boolean).join(' ');
  });

  /** As upstream, a node without a colour of the minimap has the background it was given with its style. */
  protected readonly fill = computed(() => {
    const props = this.props();
    const style = props?.node.style;
    const { background, backgroundColor } = typeof style === 'object' ? style : {};
    return [props?.color, background, backgroundColor].find(Boolean);
  });

  constructor() {
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    const part = () => ({ kind: 'custom', name: MINIMAP_NODE, id: this.id() }) as const;
    inject(DestroyRef).onDestroy(inject(ElementRegistry).register(element, part));
  }
}

/** The nodes of a minimap, in a view of their own: the one of the minimap runs whenever the viewport moves. */
@Component({
  selector: 'g[wlKitMiniMapNodes]',
  imports: [MiniMapNodeShape],
  template: `
    @for (id of ids(); track id) {
      <svg:g wlKitMiniMapNode [id]="id" [look]="look()" />
    }
  `,
  encapsulation: ViewEncapsulation.None,
})
export class MiniMapNodes {
  /** What the minimap says about its nodes. */
  readonly look = input.required<MiniMapLook>();

  protected readonly ids = inject(NodesState).ids;
}
