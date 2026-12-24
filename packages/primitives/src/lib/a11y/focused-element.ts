import { Injector, afterNextRender, inject, untracked } from '@angular/core';
import { getOverlappingArea, isSelectable, rectToRendererRect, type XYPosition } from '@wireloom/kernel';
import {
  EdgesState,
  ElementRegistry,
  FlowAnnouncer,
  FlowOptions,
  Keymap,
  NodesState,
  ViewportState,
  type ElementIds,
} from '../contracts';
import type { FlowTarget, FocusSample, KeyBinding, KeySample } from '../types';
import { injectLazy } from '../utils/inject-lazy';

type Owner = NonNullable<FlowTarget['owner']>;

const arrows: Readonly<Record<string, Readonly<XYPosition>>> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};
/** How far an arrow key moves a node without a grid. */
const pixels = 5;
const shiftFactor = 4;

/** The name upstream announces: the key without `Arrow`. */
const directionOf = ({ x, y }: Readonly<XYPosition>): string =>
  x === 0 ? (y < 0 ? 'up' : 'down') : x < 0 ? 'left' : 'right';

/** The node or edge with the focus: what the keys do to it, and what happens when it gets the focus. */
export class FocusedElement {
  private readonly injector = inject(Injector);
  private readonly nodes = inject(NodesState);
  private readonly edges = inject(EdgesState);
  private readonly elements = inject(ElementRegistry);
  private readonly viewport = inject(ViewportState);
  private readonly announcer = inject(FlowAnnouncer);
  private readonly options = inject(FlowOptions);
  private readonly multiSelectionKeyCode = this.options.get('multiSelectionKeyCode');
  // It asks for the bindings below.
  private readonly keymap = injectLazy(Keymap);
  private node: string | undefined;

  /** The keys of a node, an edge and the box around the selected nodes. An application can replace them. */
  readonly bindings: readonly KeyBinding[];

  constructor() {
    const { multiSelectionKeyCode } = this;
    this.bindings = [
      {
        // A chord has to name every key that is held, so the key that adds to the selection is part of it.
        get keyCode() {
          const adding = [multiSelectionKeyCode() ?? []].flat();
          return ['Escape', ...['', ...adding.map((key) => `${key}+`)].flatMap((held) => [`${held}Enter`, `${held} `])];
        },
        command: 'selection.set',
        when: (sample) => this.selects(sample),
        inputFor: (sample) => this.selectionAfter(sample),
        actInsideInputWithModifier: false,
      },
      {
        keyCode: Object.keys(arrows).flatMap((key) => [key, `Shift+${key}`]),
        command: 'selection.move',
        when: ({ target }) => this.moves(target),
        inputFor: ({ key, modifiers }) => this.step(key, modifiers.shift ? shiftFactor : 1),
        actInsideInputWithModifier: false,
      },
    ];
  }

  /** Follows the focus, and shows a node the keyboard has reached outside of the visible area. */
  follow(sample: FocusSample | null): void {
    const owner = sample?.target.owner;
    this.node = owner?.kind === 'node' ? owner.id : undefined;
    if (!sample?.fromKeyboard || owner?.kind !== 'node' || !this.isItself(owner, sample.event)) return;
    untracked(() => {
      const geometry = this.nodes.geometry(owner.id);
      if (!geometry || !this.option('autoPanOnNodeFocus') || this.option('disableKeyboardA11y')) return;
      const { positionAbsolute, dimensions } = geometry;
      const { x, y, zoom } = this.viewport.viewport();
      const visible = rectToRendererRect({ x: 0, y: 0, ...this.viewport.size() }, [x, y, zoom]);
      if (getOverlappingArea({ ...positionAbsolute, ...dimensions }, visible) > 0) return;
      // The absolute position. React takes the one in the parent, which is somewhere else for a child.
      void this.viewport.setCenter(
        positionAbsolute.x + dimensions.width / 2,
        positionAbsolute.y + dimensions.height / 2,
        { zoom },
      );
    });
  }

  /** Forgets the focus and what was said, because the flow ends. */
  reset(): void {
    this.node = undefined;
    this.announcer.announce('');
  }

  /**
   * Says where the node with the focus is, once it is there. An application that writes the nodes itself
   * has done so after the next render.
   *
   * @param step - how far it was to move
   */
  announceMove(step: Readonly<XYPosition>): void {
    const id = this.node;
    if (id === undefined || !this.nodes.node(id)?.selected || this.option('disableKeyboardA11y')) return;
    afterNextRender(
      () => {
        const at = this.nodes.geometry(id)?.positionAbsolute;
        if (!at) return;
        const say = this.announcer.messages()['node.a11yDescription.ariaLiveMessage'];
        // Not -0, which a message that formats numbers would show.
        const whole = (value: number): number => Math.trunc(value) || 0;
        this.announcer.announce(say({ direction: directionOf(step), x: whole(at.x), y: whole(at.y) }));
      },
      { injector: this.injector },
    );
  }

  private option(
    name: 'autoPanOnNodeFocus' | 'disableKeyboardA11y' | 'nodesDraggable' | 'elementsSelectable',
  ): boolean {
    return this.options.get(name)();
  }

  /** Whether the node or edge itself has the focus, and not something inside it. */
  private isItself({ kind, id }: Owner, event: Event): boolean {
    return event.composedPath()[0] === this.elements.elementOf(kind, id);
  }

  /** The node or edge around the focus, when the keys work on it. */
  private keyed(owner: Owner | null | undefined) {
    if (!owner || this.option('disableKeyboardA11y')) return undefined;
    const isNode = owner.kind === 'node';
    const element = isNode ? this.nodes.node(owner.id) : this.edges.edge(owner.id);
    return (element?.focusable ?? this.options.get(isNode ? 'nodesFocusable' : 'edgesFocusable')())
      ? element
      : undefined;
  }

  private selects({ key, target, event }: KeySample): boolean {
    return untracked(() => {
      const owner = target?.owner;
      const element = this.keyed(owner);
      if (!owner || !element || !isSelectable(element, this.option('elementsSelectable'))) return false;
      // Enter and Space belong to a control inside the node. Its click selects the node.
      return key === 'Escape' ? element.selected === true : this.isItself(owner, event);
    });
  }

  private selectionAfter({ key, target }: KeySample): ElementIds {
    return untracked(() => {
      const owner = target?.owner;
      const selected = { nodes: this.nodes.selectedIds(), edges: this.edges.selectedIds() };
      if (!owner) return selected;
      const { kind, id } = owner;
      const list = `${kind}s` as const;
      const others = selected[list].filter((other) => other !== id);
      const isSelectedNode = kind === 'node' && others.length < selected.nodes.length;
      const adds = this.keymap().isActive('multi-selection')();
      if (key === 'Escape' || (adds && isSelectedNode)) {
        // As upstream, an element that is deselected with the keyboard gives the focus back.
        (this.elements.elementOf(kind, id) as HTMLElement | SVGElement | null)?.blur();
        return { ...selected, [list]: others };
      }
      return adds || isSelectedNode ? { ...selected, [list]: [...others, id] } : { [list]: [id] };
    });
  }

  private moves(target: FlowTarget | null): boolean {
    return untracked(() => {
      if (target?.part.kind === 'nodes-selection') return !this.option('disableKeyboardA11y');
      const owner = target?.owner;
      const node = owner?.kind === 'node' && this.keyed(owner) ? this.nodes.node(owner.id) : undefined;
      return node?.selected === true && (node.draggable ?? this.option('nodesDraggable'));
    });
  }

  private step(key: string, factor: number): XYPosition {
    const { x = 0, y = 0 } = arrows[key] ?? {};
    const [width, height] = untracked(this.options.get('snapToGrid'))
      ? untracked(this.options.get('snapGrid'))
      : [pixels, pixels];
    return { x: x * width * factor, y: y * height * factor };
  }
}
