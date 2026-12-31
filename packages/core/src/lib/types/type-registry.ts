import {
  InjectionToken,
  computed,
  signal,
  type Provider,
  type Signal,
  type TemplateRef,
  type Type,
} from '@angular/core';
import { provideExtension, type ExtensionToken, type Unregister } from '@wireloom/primitives';

/** The component of each node type. */
export type NodeTypes = Readonly<Record<string, Type<unknown>>>;

/** The component of each edge type. Its selector is a `g` element with an attribute: `g[appButtonEdge]`. */
export type EdgeTypes = Readonly<Record<string, Type<unknown>>>;

/** The node types that are provided. */
export const NODE_TYPES: ExtensionToken<NodeTypes> = new InjectionToken('wireloom node types');

/**
 * Registers node types for the flows below, for a plugin that brings its own. The input `nodeTypes` and the templates
 * `wlNodeType` win over them, and the nearest of several providers wins.
 *
 * @example
 * ```ts
 * @Directive({ selector: 'wire-loom[appStickers]', providers: [provideNodeTypes({ sticker: StickerNode })] })
 * ```
 * @param types - the component of each type
 */
export function provideNodeTypes(types: NodeTypes): Provider[] {
  return provideExtension(NODE_TYPES, () => types);
}

/**
 * The looks of an application, by type. A template wins over a component, and the built-in looks are
 * used when there is neither.
 *
 * - **Invariant.** Of two templates for one type, the one added last wins.
 * - **Updates.** With the inputs and templates, in the change detection that changes them.
 * - **Server.** The same as in the browser.
 */
abstract class TypeRegistry {
  private readonly components = signal<Signal<Readonly<Record<string, Type<unknown>>>> | null>(null);
  private readonly templates = signal<readonly { readonly name: string; readonly template: TemplateRef<unknown> }[]>(
    [],
  );
  private readonly byName = computed(() => new Map(this.templates().map(({ name, template }) => [name, template])));

  /** Has another value when a type may be drawn by something else. */
  readonly epoch: Signal<unknown> = computed(() => [this.byName(), this.components()?.()]);

  /** The names of the types the application draws. */
  readonly names: Signal<readonly string[]> = computed(() => [
    ...new Set([...Object.keys(this.components()?.() ?? {}), ...this.byName().keys()]),
  ]);

  /**
   * What draws a type.
   *
   * @param name - the type
   * @returns the template or the component; `undefined` when the application has neither
   */
  resolve(name: string): TemplateRef<unknown> | Type<unknown> | undefined {
    const template = this.byName().get(name);
    if (template) return template;
    const components = this.components()?.();
    return components && Object.hasOwn(components, name) ? components[name] : undefined;
  }

  /**
   * Adds a template. Call it from `ngOnChanges`, so the first render has it.
   *
   * @param name - the type
   * @param template - the template
   */
  add(name: string, template: TemplateRef<unknown>): Unregister {
    const entry = { name, template };
    this.templates.update((entries) => [...entries, entry]);
    return () => {
      this.templates.update((entries) => entries.filter((other) => other !== entry));
    };
  }

  /**
   * Follows a map of components. For `<wire-loom>` only.
   *
   * @param components - the input
   */
  connect(components: Signal<Readonly<Record<string, Type<unknown>>>>): void {
    this.components.set(components);
  }
}

/** The node types of a flow: the input `nodeTypes`, what is provided behind it, and the templates `wlNodeType`. */
export class NodeTypeRegistry extends TypeRegistry {}

/** The edge types of a flow: the input `edgeTypes` and the templates `wlEdgeType`. */
export class EdgeTypeRegistry extends TypeRegistry {}
