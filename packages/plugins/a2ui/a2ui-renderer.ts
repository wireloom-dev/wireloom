import {
  A2uiRendererService,
  AngularCatalog,
  BasicCatalogBase,
  CatalogComponent,
  ComponentHostComponent,
  createComponentImplementation,
  type AngularCatalogComponent,
  type Child,
} from '@a2ui/angular';
import { ComponentContext, type ComponentApi } from '@a2ui/web_core';
import {
  ActionSchema,
  ChildListSchema,
  DynamicBooleanSchema,
  DynamicStringListSchema,
  DynamicValueSchema,
} from '@a2ui/web_core/v1_0';
import {
  Component,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { z } from 'zod';
import { A2uiFlow, type FlowProblem, type FlowSettings } from './a2ui-flow';
import { contextOf, type FlowAction, type FlowActionName } from './flow-actions';
import { instructionsFor } from './instructions';

/*
 * The one file that touches the renderer of A2UI. Everything it takes for granted of it is in `a2ui-binding.spec.ts`.
 */

/** What the application decides about the catalog. */
export interface FlowCatalogOptions extends FlowSettings {
  /**
   * The id of the catalog. Give one of your own as soon as you add components or types, because an agent may know a
   * catalog by its id.
   *
   * @default 'urn:wireloom:a2ui:flow:v1'
   */
  readonly id?: string;
  /** More components for the catalog. The ones of the basic catalog of A2UI are always there. */
  readonly components?: readonly AngularCatalogComponent[];
  /** What the agent should know besides, such as what the `data` of your node types holds. */
  readonly instructions?: string;
}

const nodesText =
  'The nodes: a list, or an object by id. A node has id, label, x, y, width, height, type, slot, data, sourcePosition, targetPosition and style; only the id is needed.';
const edgesText =
  'The edges: a list, or an object by id. An edge has source, target, id, label, type, animated, sourceHandle, targetHandle, style, labelStyle, markerStart and markerEnd; source and target are needed.';

const FlowApi = {
  name: 'Flow',
  schema: z.object({
    nodes: DynamicValueSchema.describe(nodesText),
    edges: DynamicValueSchema.describe(edgesText).optional(),
    positions: DynamicValueSchema.describe(
      'Places by node id, each with x and y. Stronger than those of the nodes. Bind it to get the moves of the user.',
    ).optional(),
    selected: DynamicStringListSchema.describe(
      'The ids of the selected nodes. Bind it to get what the user selects.',
    ).optional(),
    direction: z
      .enum(['TB', 'LR', 'BT', 'RL'])
      .describe('Which way the edges point: down, to the right, up or to the left. TB by default.')
      .optional(),
    fitView: DynamicBooleanSchema.describe(
      'Whether the whole diagram is brought into view. True by default.',
    ).optional(),
    interactive: DynamicBooleanSchema.describe(
      'Whether the user can move, select and connect. True by default.',
    ).optional(),
    children: ChildListSchema.optional(),
    onNodeClick: ActionSchema.optional(),
    onConnect: ActionSchema.optional(),
    onSelectionChange: ActionSchema.optional(),
    onNodeMove: ActionSchema.optional(),
  }),
} satisfies ComponentApi;

const actions: Readonly<Record<FlowActionName, string>> = {
  nodeClick: 'onNodeClick',
  connect: 'onConnect',
  selectionChange: 'onSelectionChange',
  nodeMove: 'onNodeMove',
};
const values = ['nodes', 'edges', 'positions', 'selected', 'direction', 'fitView', 'interactive'] as const;
type Values = Readonly<Record<(typeof values)[number], unknown>>;

/** A copy as deep as a signal needs to tell that something has changed: the data model changes its objects in place. */
const renew = (value: unknown): unknown =>
  Array.isArray(value) ? [...(value as unknown[])] : typeof value === 'object' && value ? { ...value } : value;

/** The catalog, with what the application has decided. */
class FlowCatalog extends AngularCatalog {
  constructor(readonly settings: FlowCatalogOptions) {
    const id = settings.id ?? 'urn:wireloom:a2ui:flow:v1';
    const flow = createComponentImplementation(FlowApi, A2uiFlowHost);
    const basic = new BasicCatalogBase({ id, extraComponents: [...(settings.components ?? []), flow] });
    const { components, functions, themeSchema } = basic;
    super(id, '1.0', [...components.values()], [...functions.values()], themeSchema, instructionsFor(settings));
  }
}

/**
 * The `Flow` of the catalog: takes the properties from the surface to the flow, and the actions of the user back.
 *
 * It reads the data model itself. The `props` of the renderer do not tell when something deep inside a bound value has
 * changed, such as `/nodes/1/label` of a flow that is bound to `/nodes`, and they rewrite some names inside a value.
 */
@Component({
  selector: 'wl-a2ui-flow-host',
  imports: [A2uiFlow, ComponentHostComponent],
  template: `
    <wl-a2ui-flow
      [nodes]="sent().nodes"
      [edges]="sent().edges"
      [positions]="sent().positions"
      [selected]="sent().selected"
      [direction]="sent().direction"
      [fitView]="sent().fitView !== false"
      [interactive]="sent().interactive !== false"
      [asked]="asked()"
      [settings]="settings()"
      [content]="content"
      (positionsChange)="props().positions?.onUpdate($event)"
      (selectedChange)="props().selected?.onUpdate([...$event])"
      (action)="act($event)"
      (problem)="report($event)"
    />
    <ng-template #content let-id let-label="label">
      @if (childOf(id); as child) {
        <a2ui-component-host [componentKey]="child" [surfaceId]="surfaceId()" />
      } @else {
        {{ label }}
      }
    </ng-template>
  `,
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: contents' },
})
class A2uiFlowHost extends CatalogComponent<typeof FlowApi> {
  private readonly renderer = inject(A2uiRendererService);
  /** Counts the changes of the data model below the bound paths. */
  private readonly changes = signal(0);

  /**
   * Whether components can go into the nodes. The ones of the basic catalog are custom elements, which the renderer
   * cannot create on the server, so there and until the page is hydrated a node shows its label.
   */
  private readonly isInBrowser = signal(false);

  private readonly surface = computed(() => this.renderer.surfaceGroup.getSurface(this.surfaceId()));
  /** The component and its place in the data model. It is a new one when the agent has sent the component again. */
  private readonly context = computed(() => {
    this.props();
    const surface = this.surface();
    if (!surface?.componentsModel.get(this.componentId())) return undefined;
    return new ComponentContext(surface, this.componentId(), this.dataContextPath());
  });
  private readonly properties = computed((): Readonly<Record<string, unknown>> => ({
    ...this.context()?.componentModel.properties,
  }));

  /** The values as they are now. */
  protected readonly sent = computed((): Values => {
    this.changes();
    const data = this.context()?.dataContext;
    const read = (name: string): unknown => renew(data?.resolveDynamicValue(this.properties()[name]));
    return Object.fromEntries(values.map((name) => [name, read(name)])) as Values;
  });
  protected readonly asked = computed(
    (): ReadonlySet<FlowActionName> =>
      new Set((Object.keys(actions) as FlowActionName[]).filter((name) => this.properties()[actions[name]])),
  );
  protected readonly settings = computed((): FlowSettings => {
    const catalog = this.context()?.componentModel.catalog ?? this.surface()?.defaultCatalog;
    return catalog instanceof FlowCatalog ? catalog.settings : {};
  });
  private readonly children = computed(
    () =>
      new Map(
        this.props()
          .children?.value()
          .map((child) => [child.id, child]),
      ),
  );

  constructor() {
    super();
    afterNextRender(() => {
      this.isInBrowser.set(true);
    });
    effect((onCleanup) => {
      const data = this.context()?.dataContext;
      const properties = this.properties();
      if (!data) return;
      const bound = values.filter((name) => typeof properties[name] === 'object');
      const subscriptions = bound.map((name) =>
        data.subscribeDynamicValue(properties[name], () => {
          untracked(() => {
            this.changes.update((count) => count + 1);
          });
        }),
      );
      onCleanup(() => {
        for (const subscription of subscriptions) subscription.unsubscribe();
      });
    });
  }

  /** The component a node names, when the flow has it as a child. */
  protected childOf(id: unknown): Child | undefined {
    return this.isInBrowser() ? this.children().get(id as string) : undefined;
  }

  /** Sends what the user did, with the context the agent has asked for. */
  protected act(action: FlowAction): void {
    const context = this.context();
    const asked = this.properties()[actions[action.name]];
    if (!context || typeof asked !== 'object' || !asked) return;
    const withContext = async (): Promise<unknown> => {
      const resolved: unknown = await context.dataContext.resolveAction({ ...asked }, { userActivation: true });
      // A function of the catalog has run by now, and there is nothing to send.
      if (typeof resolved !== 'object' || !resolved || !('event' in resolved)) return undefined;
      const event = resolved.event as { context?: unknown };
      return { ...resolved, event: { ...event, context: contextOf(event.context, action) } };
    };
    // The renderer waits for it, and tells the agent when it fails.
    void this.surface()?.dispatchAction(withContext(), this.componentId());
  }

  /** Tells the agent what is wrong with what it sent. */
  protected report({ code, message }: FlowProblem): void {
    void this.surface()?.dispatchError({ code: code === 'refused' ? 'FLOW_REFUSED' : 'FLOW_INCOMPLETE', message });
  }
}

/**
 * A catalog for the Angular renderer of A2UI: the basic catalog, and `Flow` for diagrams.
 *
 * @param options - the node and edge types an agent may use, how much it may send, and what lays out its nodes
 * @returns the catalog, with its schema (`toJson()`) and its `instructions` for the prompt of the agent
 *
 * @example
 * ```ts
 * bootstrapApplication(App, {
 *   providers: [
 *     provideA2UI({
 *       catalogs: [flowCatalog({ nodeTypes: { task: TaskNode } })],
 *       actionHandler: (action) => sendToAgent(action),
 *     }),
 *   ],
 * });
 * ```
 */
export function flowCatalog(options: FlowCatalogOptions = {}): AngularCatalog {
  return new FlowCatalog(options);
}
