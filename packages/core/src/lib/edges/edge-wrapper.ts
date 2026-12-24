import {
  Component,
  ElementRef,
  Renderer2,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { errorMessages, type DomAttributes, type Edge } from '@wireloom/kernel';
import { ENTITY_ORIGIN, EdgesState, FLOW_ID, FlowDiagnostics, FlowOptions, WlEdge } from '@wireloom/primitives';
import { interactionWidthOf, toCssDeclarations } from './edge-inputs';
import { EdgeLooks } from './edge-looks';
import { EdgeText } from './edge-text';
import { EdgeView } from './edge-view';
import { ElementAttributes } from './element-attributes';

/**
 * One edge: the `svg` with its stacking order, and in it the `g` with the classes and attributes of
 * upstream around the look of its type. An edge that is hidden or has no end points is an empty `svg`.
 */
@Component({
  selector: 'svg[wlKitEdge]',
  imports: [EdgeText, EdgeView, ElementAttributes, WlEdge],
  templateUrl: './edge-wrapper.html',
  encapsulation: ViewEncapsulation.None,
  // The array defines the edge; the directive only shows it.
  providers: [{ provide: ENTITY_ORIGIN, useValue: 'array' }],
})
export class EdgeWrapper {
  private readonly edges = inject(EdgesState);
  private readonly looks = inject(EdgeLooks);
  private readonly flowId = inject(FLOW_ID);
  private readonly options = inject(FlowOptions);
  private readonly elementsSelectable = this.options.get('elementsSelectable');
  private readonly edgesFocusable = this.options.get('edgesFocusable');
  private readonly noPanClass = this.options.get('noPanClass');

  /** The edge. */
  readonly id = input.required<string>();

  /** Undefined for an edge that is not drawn. */
  protected readonly shown = computed((): Edge | undefined => {
    const edge = this.edges.edge(this.id());
    return edge && !edge.hidden && this.edges.endpoints(edge.id) ? edge : undefined;
  });

  protected readonly look = computed(() => this.looks.of(this.shown()?.type));
  protected readonly style = computed(() => toCssDeclarations(this.shown()?.style));
  protected readonly interactionWidth = computed(() => interactionWidthOf(this.shown()?.interactionWidth));

  /** In the order of upstream. The rules for `inactive` need to know whether somebody listens, which nobody can. */
  protected readonly classes = computed(() => {
    const edge = this.shown();
    return [
      'angular-flow__edge',
      `angular-flow__edge-${this.look().type}`,
      edge?.class,
      edge?.className,
      this.noPanClass(),
      edge?.selected && 'selected',
      edge?.animated && 'animated',
      (edge?.selectable ?? this.elementsSelectable()) && 'selectable',
    ]
      .filter(Boolean)
      .join(' ');
  });

  protected readonly attributes = computed((): DomAttributes => {
    const edge = this.shown();
    if (!edge) return {};
    const { id, source, target, ariaLabel, ariaRole, domAttributes } = edge;
    const focusable = edge.focusable ?? this.edgesFocusable();
    return {
      tabindex: focusable ? 0 : null,
      role: ariaRole ?? (focusable ? 'group' : 'img'),
      'aria-roledescription': 'edge',
      'data-id': id,
      'data-testid': `wl__edge-${id}`,
      // An empty label is none, and `null`, which data written for React Flow has, leaves the attribute out.
      'aria-label': ariaLabel === undefined || ariaLabel === '' ? `Edge from ${source} to ${target}` : ariaLabel,
      'aria-describedby': focusable ? `angular-flow__edge-desc-${this.flowId()}` : null,
      ...domAttributes,
    };
  });

  constructor() {
    const renderer = inject(Renderer2);
    const element = inject<ElementRef<SVGElement>>(ElementRef).nativeElement;
    const diagnostics = inject(FlowDiagnostics);
    // A host binding would run in the view of the list, so every edge would run with this one.
    effect(() => {
      renderer.setStyle(element, 'z-index', this.edges.zIndex(this.id()).toString());
      const { unknown } = this.look();
      if (unknown === undefined) return;
      untracked(() => {
        diagnostics.report('011', errorMessages.error011(unknown));
      });
    });
  }
}
