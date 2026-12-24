// What a page tells the runner: the state of the flow and what happened since the last time it was asked. The DOM is
// read by the same code in both applications; only the prefix of the classes differs.
import { perform, type Call, type Methods } from './calls';
import type { Settings, XY } from './settings';

/** An event of the flow: its name as an output of the library has it, and what it carried, without the native event. */
export interface FlowEvent {
  readonly name: string;
  readonly detail: Readonly<Record<string, unknown>>;
}

export interface NodeState {
  readonly id: string;
  /** In the data of the application. */
  readonly position: XY;
  readonly width: number | null;
  readonly height: number | null;
  readonly selected: boolean;
  readonly dragging: boolean;
}

export interface EdgeState {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly sourceHandle: string | null;
  readonly targetHandle: string | null;
  readonly selected: boolean;
}

export interface Box extends XY {
  readonly width: number;
  readonly height: number;
}

/** What is on the screen. */
export interface Drawn {
  /** The nodes in flow coordinates, by id, with the layer they are in. */
  readonly nodes: Readonly<Record<string, Box & { readonly z: number }>>;
  /** The path of each edge, by id. */
  readonly edges: Readonly<Record<string, string>>;
  readonly viewport: { readonly x: number; readonly y: number; readonly zoom: number };
  /** The rectangle somebody draws to select, on the screen. */
  readonly marquee: Box | null;
  /** The box around the selected nodes, on the screen. */
  readonly selectionBox: Box | null;
  readonly connectionLine: string | null;
  /** The node or edge with the focus. */
  readonly focus: string | null;
}

export interface FlowState {
  readonly nodes: readonly NodeState[];
  readonly edges: readonly EdgeState[];
  readonly drawn: Drawn;
}

/** One look at the page. */
export interface Frame extends FlowState {
  /** What happened since the look before, in order. */
  readonly events: readonly FlowEvent[];
  /** The changes the flow asked for since then, sorted: how they are grouped is up to the library. */
  readonly changes: readonly string[];
}

/** A handle of a node, in flow coordinates relative to it. */
export interface HandleState extends Box {
  readonly nodeId: string;
  readonly id: string | null;
  readonly type: string;
}

/** `window.conformance` of both applications. */
export interface Probe {
  /** Whether every node is measured and shown. */
  ready(): boolean;
  /** The state now, and what happened since the last call. */
  look(): Frame;
  /** Changes options while the flow runs. */
  set(settings: Settings): void;
  /** Calls a method of the flow instance. What it returns is an event. */
  call(call: Call): void;
  /** The handles as they are drawn, for a recording. */
  handles(): readonly HandleState[];
}

declare global {
  interface Window {
    /** From when the application has started. */
    conformance: Probe;
  }
}

/** What an application knows by itself. */
export interface ProbeSource {
  readonly prefix: 'react-flow' | 'angular-flow';
  nodes(): readonly ApplicationNode[];
  edges(): readonly ApplicationEdge[];
  set(settings: Settings): void;
  /** The flow instance. */
  methods(): Methods;
}

interface ApplicationNode {
  readonly id: string;
  readonly position: XY;
  readonly hidden?: boolean | undefined;
  readonly selected?: boolean | undefined;
  readonly dragging?: boolean | undefined;
  readonly measured?: { readonly width?: number | undefined; readonly height?: number | undefined } | undefined;
}

interface ApplicationEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly sourceHandle?: string | null | undefined;
  readonly targetHandle?: string | null | undefined;
  readonly selected?: boolean | undefined;
}

/** Enough for any screen, and short enough to read. */
export const round = (value: number): number => Math.round(value * 1e6) / 1e6 + 0;

const point = ({ x, y }: XY): XY => ({ x: round(x), y: round(y) });

const boxOf = (element: Element): Box => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { ...point({ x, y }), width: round(width), height: round(height) };
};

const pathOf = (path: Element | null): string | null =>
  path?.getAttribute('d')?.replaceAll(/-?\d+(\.\d+)?(e-?\d+)?/g, (number) => String(round(Number(number)))) ?? null;

export class Recorder implements Probe {
  private events: FlowEvent[] = [];
  private changes: string[] = [];

  constructor(private readonly source: ProbeSource) {
    window.conformance = this;
  }

  /** Writes an event down. */
  log(name: string, detail: Readonly<Record<string, unknown>> = {}): void {
    this.events.push({ name, detail });
  }

  /** Writes changes down that the flow asked for. */
  logChanges(kind: 'node' | 'edge', changes: Iterable<Change>): void {
    for (const change of changes) this.changes.push(`${kind} ${describeChange(change)}`);
  }

  ready(): boolean {
    const nodes = this.source.nodes().filter(({ hidden }) => !hidden);
    return (
      nodes.length > 0 &&
      nodes.every(({ measured }) => measured?.width) &&
      this.all('node').length === nodes.length &&
      this.all('node').every(({ style }) => style.visibility !== 'hidden')
    );
  }

  look(): Frame {
    const { events, changes } = this;
    this.events = [];
    this.changes = [];
    return { ...this.state(), events, changes: changes.sort() };
  }

  set(settings: Settings): void {
    this.source.set(settings);
  }

  call(call: Call): void {
    void perform(this.source.methods(), call, (name, detail) => {
      this.log(name, detail);
    });
  }

  handles(): readonly HandleState[] {
    const { zoom } = this.viewport();
    return this.all('node').flatMap((node) => {
      const origin = node.getBoundingClientRect();
      return [...node.querySelectorAll<HTMLElement>(`.${this.source.prefix}__handle`)].map((handle) => {
        const { x, y, width, height } = handle.getBoundingClientRect();
        return {
          nodeId: node.dataset['id'] ?? '',
          id: handle.dataset['handleid'] ?? null,
          type: handle.classList.contains('source') ? 'source' : 'target',
          ...point({ x: (x - origin.x) / zoom, y: (y - origin.y) / zoom }),
          width: round(width / zoom),
          height: round(height / zoom),
        };
      });
    });
  }

  private state(): FlowState {
    return {
      nodes: this.source.nodes().map(({ id, position, measured, selected, dragging }) => ({
        id,
        position: point(position),
        width: measured?.width ?? null,
        height: measured?.height ?? null,
        selected: selected ?? false,
        dragging: dragging ?? false,
      })),
      edges: this.source.edges().map(({ id, source, target, sourceHandle, targetHandle, selected }) => ({
        id,
        source,
        target,
        sourceHandle: sourceHandle ?? null,
        targetHandle: targetHandle ?? null,
        selected: selected ?? false,
      })),
      drawn: this.drawn(),
    };
  }

  private drawn(): Drawn {
    const { prefix } = this.source;
    const marquee = document.querySelector(`.${prefix}__selection`);
    const selectionBox = document.querySelector(`.${prefix}__nodesselection-rect`);
    const focus = document.activeElement?.closest<HTMLElement>(`.${prefix}__node, .${prefix}__edge`);
    return {
      nodes: Object.fromEntries(
        this.all('node').map((node) => {
          const { e: x, f: y } = new DOMMatrix(node.style.transform);
          const box = { ...point({ x, y }), width: node.offsetWidth, height: node.offsetHeight };
          return [node.dataset['id'] ?? '', { ...box, z: Number(node.style.zIndex) }];
        }),
      ),
      edges: Object.fromEntries(
        this.all('edge').map((edge) => [
          edge.dataset['id'] ?? '',
          pathOf(edge.querySelector(`.${prefix}__edge-path`)) ?? '',
        ]),
      ),
      viewport: this.viewport(),
      marquee: marquee && boxOf(marquee),
      selectionBox: selectionBox && boxOf(selectionBox),
      connectionLine: pathOf(document.querySelector(`.${prefix}__connection-path`)),
      focus: focus?.dataset['id'] ?? null,
    };
  }

  private viewport(): Drawn['viewport'] {
    const style = document.querySelector<HTMLElement>(`.${this.source.prefix}__viewport`)?.style.transform ?? '';
    const { a, e, f } = new DOMMatrix(style);
    return { ...point({ x: e, y: f }), zoom: round(a) };
  }

  /** The nodes or the edges on the screen. By class: handles carry a `data-id` too. */
  private all(kind: 'node' | 'edge'): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>(`.${this.source.prefix}__${kind}`)];
  }
}

/** The fields of a change that say something, whatever its type. */
interface Change {
  readonly id: string;
  readonly type: string;
  readonly position?: XY | undefined;
  readonly dragging?: boolean | undefined;
  readonly dimensions?: { readonly width: number; readonly height: number } | undefined;
  readonly resizing?: boolean | undefined;
  readonly setAttributes?: boolean | string | undefined;
  readonly selected?: boolean;
}

function describeChange(change: Change): string {
  const { id, type, position, dragging, dimensions, resizing, setAttributes, selected } = change;
  const words = [id, type];
  if (position) words.push(`${String(round(position.x))},${String(round(position.y))}`);
  if (dragging !== undefined) words.push(dragging ? 'dragging' : 'dropped');
  if (dimensions) words.push(`${String(round(dimensions.width))}x${String(round(dimensions.height))}`);
  if (resizing !== undefined) words.push(resizing ? 'resizing' : 'resized');
  if (setAttributes) words.push(`sets ${setAttributes === true ? 'both' : setAttributes}`);
  if (selected !== undefined) words.push(selected ? 'on' : 'off');
  return words.join(' ');
}
