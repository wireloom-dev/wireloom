import {
  Injector,
  OutputEmitterRef,
  booleanAttribute,
  createComponent,
  inputBinding,
  signal,
  type ComponentRef,
} from '@angular/core';
import { Wireloom, WlFlow, type Viewport, type WireloomInstance } from '@wireloom/core';
import { HOST_NODES, componentsOf, type HostNodes, type Place } from './host-node';
import type { PropertyName } from './property-names';
import type { Application, SharedApplication } from './shared-application';
import type { HostNodeTypes, WireloomElementOptions } from './types';

/**
 * The flow of one element: `<wire-loom>` as its child, so that a host may set the classes and styles of the element
 * as a whole, as React and Vue do.
 */
export class ElementFlow {
  /** What the host has set, and the arrays as the flow has changed them. */
  private readonly values = new Map<PropertyName, unknown>();
  private readonly types = signal<HostNodeTypes>({});
  private view: ComponentRef<Wireloom> | undefined;
  /** One object for each stay in the page, because the application may be there after the element has left. */
  private stay: object | undefined;
  /** Where the flow was when it left. */
  private left: Viewport | undefined;

  constructor(
    private readonly element: HTMLElement,
    private readonly id: string,
    private readonly application: SharedApplication,
    private readonly options: WireloomElementOptions,
  ) {}

  /** The flow, while there is one. */
  get instance(): WireloomInstance | undefined {
    return this.view?.instance.instance;
  }

  /** The value of a property. */
  get(name: PropertyName): unknown {
    return this.values.get(name);
  }

  /** Sets a property. The same value again does nothing. */
  set(name: PropertyName, value: unknown): void {
    if (Object.is(this.values.get(name), value)) return;
    this.values.set(name, value);
    if (this.view) this.apply(this.view, name, value);
  }

  /** The element is in the page. */
  async enter(): Promise<void> {
    if (this.stay) return;
    const stay = {};
    this.stay = stay;
    const application = await this.application.enter();
    if (this.stay === stay) this.start(application);
  }

  /** The element has left the page. */
  leave(): void {
    if (!this.stay) return;
    this.stay = undefined;
    const { view } = this;
    if (view) {
      this.left = view.instance.instance.getViewport();
      this.view = undefined;
      view.destroy();
      (view.location.nativeElement as HTMLElement).remove();
    }
    void this.application.leave();
  }

  private start(application: Application): void {
    const { injector } = application;
    const place: Place = (component, elementInjector, inputs, element) => {
      const ref = createComponent(component, {
        environmentInjector: injector,
        elementInjector,
        bindings: Object.entries(inputs)
          .filter(([, value]) => value !== undefined)
          .map(([name, value]) => inputBinding(name, () => value as unknown)),
        // Angular empties an element it is given, and puts these back.
        ...(element && { hostElement: element, projectableNodes: [[...element.childNodes]] }),
      });
      application.attachView(ref.hostView);
      return ref;
    };
    const nodes: HostNodes = { types: this.types, place };
    const view = createComponent(Wireloom, {
      environmentInjector: injector,
      elementInjector: Injector.create({ providers: [{ provide: HOST_NODES, useValue: nodes }] }),
      directives: [...(this.options.plugins ?? [])],
    });
    this.view = view;
    view.setInput('id', this.id);
    for (const [name, value] of this.values) this.apply(view, name, value);
    // An element that comes back shows what it has shown.
    if (this.left) {
      view.setInput('defaultViewport', this.left);
      view.setInput('fitView', false);
    }
    this.dispatchOutputs(view.injector.get(WlFlow));

    const root = view.location.nativeElement as HTMLElement;
    for (const part of this.options.parts ?? []) {
      const [component, inputs] = 'length' in part && typeof part !== 'function' ? part : [part, {}];
      const ref = place(component, view.injector, inputs);
      root.append(ref.location.nativeElement as HTMLElement);
      view.onDestroy(() => {
        ref.destroy();
      });
    }
    // No template of ours is around it, so no hydration looks for it.
    this.element.append(root);
    application.attachView(view.hostView);
  }

  private apply(view: ComponentRef<Wireloom>, name: PropertyName, value: unknown): void {
    if (name !== 'nodeTypes') {
      view.setInput(name, value);
      return;
    }
    const types = (value ?? {}) as HostNodeTypes;
    this.types.set(types);
    view.setInput(name, componentsOf(types));
  }

  /** Every output is an event. They are found on the directive that has them, so a new one is an event as well. */
  private dispatchOutputs(flow: WlFlow): void {
    for (const [name, output] of Object.entries(flow) as [string, unknown][]) {
      if (!(output instanceof OutputEmitterRef)) continue;
      // The arrays have the names of `<wire-loom>`: `nodesOfChange` is `nodesChange`.
      const type = name.replace('OfChange', 'Change');
      output.subscribe((detail: unknown) => {
        if (this.keeps(type)) this.set(type.slice(0, -'Change'.length) as PropertyName, detail);
        this.element.dispatchEvent(new CustomEvent(type, { detail }));
      });
    }
  }

  /** Whether a property follows the flow, as with `[(nodes)]`. The state of a controlled flow is the host's. */
  private keeps(type: string): boolean {
    if (type === 'viewportChange') return this.values.get('viewport') !== undefined;
    if (type !== 'nodesChange' && type !== 'edgesChange') return false;
    return !booleanAttribute(this.values.get('controlled') ?? false);
  }
}
