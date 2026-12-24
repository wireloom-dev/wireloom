import {
  Directive,
  Injector,
  TemplateRef,
  ViewContainerRef,
  inject,
  input,
  inputBinding,
  reflectComponentType,
  type OnChanges,
  type Signal,
  type Type,
} from '@angular/core';
import type { ConnectionLineContext, ConnectionLineProps } from './connection-line-template';

/** What a line gets, each as a signal of its own. */
export type ConnectionLineSignals = { readonly [Name in keyof ConnectionLineProps]: Signal<ConnectionLineProps[Name]> };

/**
 * Puts the component or the template of the application here, inside the `g` element of the line. Only the
 * inputs a component declares are set.
 */
@Directive({ selector: 'ng-container[wlKitConnectionLineView]' })
export class ConnectionLineView implements OnChanges {
  private readonly container = inject(ViewContainerRef);
  private readonly injector = inject(Injector);

  /** The template or the component. */
  readonly wlKitConnectionLineView = input.required<TemplateRef<unknown> | Type<unknown>>();

  /** What it gets. */
  readonly props = input.required<ConnectionLineSignals>();

  ngOnChanges(): void {
    this.container.clear();
    const view = this.wlKitConnectionLineView();
    const props: Readonly<Record<string, Signal<unknown> | undefined>> = this.props();
    if (view instanceof TemplateRef) {
      this.container.createEmbeddedView(view, contextOf(this.props()), { injector: this.injector });
      return;
    }
    const bindings = (reflectComponentType(view)?.inputs ?? []).flatMap(({ templateName }) => {
      const prop = Object.hasOwn(props, templateName) ? props[templateName] : undefined;
      return prop ? [inputBinding(templateName, prop)] : [];
    });
    this.container.createComponent(view, { bindings });
  }
}

/** An object whose getters read the signals, so a view runs again only for what it reads. */
function contextOf(props: ConnectionLineSignals): ConnectionLineContext {
  const context = {};
  for (const [name, get] of [...Object.entries(props), ['$implicit', props.connection] as const]) {
    Object.defineProperty(context, name, { enumerable: true, get });
  }
  return context as ConnectionLineContext;
}
