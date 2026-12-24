import type { EnvironmentProviders, InputSignalWithTransform, OutputEmitterRef, Provider, Type } from '@angular/core';
import type {
  Edge,
  EdgeTypes,
  Node,
  NodeProps,
  Wireloom,
  WireloomFeature,
  WireloomInstance,
  WlFlow,
  WlHandle,
} from '@wireloom/core';

/** The two types of an input: what is read, and what may be written. */
type InputTypes<Member> = Member extends InputSignalWithTransform<infer Read, infer Write> ? [Read, Write] : never;

/** What may be written to each input of a component or directive. */
export type InputsOf<Component> = {
  -readonly [Name in keyof Component as [InputTypes<Component[Name]>] extends [never] ? never : Name]?:
    InputTypes<Component[Name]>[1] | undefined;
};

/** What a node template of the host is told about its node: the properties of a custom node without its position. */
export type HostNodeProps<NodeType extends Node = Node> = Omit<
  NodeProps<NodeType>,
  'positionAbsoluteX' | 'positionAbsoluteY'
>;

/** What a handle can be told. Without a `type` it is a source, without a `position` it is at the top. */
export type HostHandleOptions = InputsOf<WlHandle>;

/**
 * The node a template of the host draws.
 *
 * @example
 * ```ts
 * node.watch(({ data }) => (title.textContent = String(data['title'])));
 * ```
 */
export interface HostNode<NodeType extends Node = Node> {
  /** The properties of the node as they are now. Another object after each change. */
  readonly props: HostNodeProps<NodeType>;
  /** The flow with all its nodes, to change this one: `node.instance.updateNodeData(node.props.id, { done: true })`. */
  readonly instance: WireloomInstance;
  /**
   * Calls a function now, and again after each change of the node. A node that is only moved has not changed.
   *
   * @param listener - gets the properties of the node
   * @returns a function that ends it; the end of the node does as well
   */
  readonly watch: (listener: (props: HostNodeProps<NodeType>) => unknown) => () => void;
  /**
   * Makes an element inside the node a handle, where edges start or end.
   *
   * @param element - an element of the host; it keeps its content and gets the classes of a handle
   * @param options - the type, the side, the id
   * @returns a function that ends it; the end of the node does as well
   */
  readonly handle: (element: Element, options?: HostHandleOptions) => () => void;
}

/**
 * Draws the nodes of a type without Angular. It is called once for each node, with an empty element that
 * belongs to the host from then on. A function it returns is called when the node goes.
 *
 * @param element - where to draw
 * @param node - what to draw, and how to hear of changes
 *
 * @example
 * ```ts
 * const task: HostNodeTemplate = (element, node) => {
 *   const title = element.appendChild(document.createElement('b'));
 *   node.watch(({ data }) => (title.textContent = String(data['title'])));
 *   node.handle(element.appendChild(document.createElement('div')), { type: 'source', position: 'right' });
 * };
 * ```
 */
export type HostNodeTemplate<NodeType extends Node = Node> = {
  // The type of a method, so that a template for one type of node fits into the map of all of them.
  draw(element: HTMLElement, node: HostNode<NodeType>): unknown;
}['draw'];

/** What draws each node type: a function of the host, or an Angular component. */
export type HostNodeTypes = Readonly<Record<string, HostNodeTemplate | Type<unknown>>>;

/**
 * The properties of the element: the inputs of `<wire-loom>` by the same names, without `id`. `undefined` is
 * the default of an option.
 */
export type WireloomElementProperties<N extends Node = Node, E extends Edge = Edge> = Omit<
  InputsOf<WlFlow<N, E>>,
  'id' | 'nodesOf' | 'edgesOf'
> &
  Omit<InputsOf<Wireloom<N, E>>, 'nodeTypes' | 'edgeTypes'> & {
    /** What draws each node type. */
    nodeTypes?: HostNodeTypes | undefined;
    /** The Angular component of each edge type. */
    edgeTypes?: EdgeTypes | undefined;
  };

/** The outputs of `<wire-loom>` by the names they have there. */
type EventName<Name> = Name extends `${infer List}OfChange` ? `${List}Change` : Name;

/** What an output emits, in a list: an output may emit nothing. */
type Emitted<Member> = Member extends OutputEmitterRef<infer Value> ? [Value] : never;

/** The events of the element: the outputs of `<wire-loom>` by the same names, with what they emit in `detail`. */
export type WireloomElementEventMap<N extends Node = Node, E extends Edge = Edge> = {
  -readonly [
    Name in keyof WlFlow<N, E> as [Emitted<WlFlow<N, E>[Name]>] extends [never] ? never : EventName<Name>
  ]: CustomEvent<Emitted<WlFlow<N, E>[Name]>[0]>;
};

/**
 * The element that `defineWireloomElement()` defines.
 *
 * @example
 * ```ts
 * const flow = document.createElement('wire-loom-element') as WireloomElement;
 * flow.nodes = [{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } }];
 * flow.addEventListener('nodesChange', ({ detail }) => save(detail));
 * document.body.append(flow);
 * ```
 */
export type WireloomElement<N extends Node = Node, E extends Edge = Edge> = WireloomElementProperties<N, E> & {
  /** The commands and queries of the flow. `undefined` until it has started, and after it has left the page. */
  readonly instance: WireloomInstance<N, E> | undefined;
  addEventListener<Name extends keyof WireloomElementEventMap<N, E>>(
    type: Name,
    listener: (event: WireloomElementEventMap<N, E>[Name]) => unknown,
    options?: boolean | AddEventListenerOptions,
  ): void;
  // The last, so that its `addEventListener` for any name is.
} & HTMLElement;

/** A component, alone or with the inputs it gets. */
export type ElementPart = Type<unknown> | readonly [part: Type<unknown>, inputs: Readonly<Record<string, unknown>>];

/**
 * What every element of a name has.
 *
 * @example
 * ```ts
 * defineWireloomElement('flow-editor', {
 *   parts: [Background, [MiniMap, { pannable: true }]],
 *   plugins: [WlHistory],
 *   features: [withDefaults({ snapToGrid: true })],
 * });
 * ```
 */
export interface WireloomElementOptions {
  /**
   * What an Angular application writes between the tags of `<wire-loom>`: `Background`, `Controls`, `MiniMap`.
   *
   * @default `[]`
   */
  readonly parts?: readonly ElementPart[];
  /**
   * The directives of plugins, which an Angular application writes on `<wire-loom>`.
   *
   * @default `[]`
   */
  readonly plugins?: readonly Type<unknown>[];
  /**
   * The features of `provideWireloom()`.
   *
   * @default `[]`
   */
  readonly features?: readonly WireloomFeature[];
  /**
   * More providers for the application behind the elements.
   *
   * @default `[]`
   */
  readonly providers?: readonly (Provider | EnvironmentProviders)[];
}
