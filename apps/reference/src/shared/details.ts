// What the runner compares of each event. The two libraries pass the same things in different shapes: several
// arguments there, one object here.
import { round } from './probe';
import type { XY } from './settings';

type Detail = Readonly<Record<string, unknown>>;

interface HandleRef {
  readonly nodeId: string;
  readonly id?: string | null | undefined;
  readonly type?: string | null | undefined;
}

interface ConnectionResult {
  readonly isValid: boolean | null;
  readonly fromHandle: HandleRef | null;
  readonly toHandle: HandleRef | null;
}

const handle = (ref: HandleRef | null): string | null => ref && [ref.nodeId, ref.type ?? '', ref.id ?? ''].join('/');

const place = ({ id, position }: { readonly id: string; readonly position: XY }): string =>
  `${id} ${String(round(position.x))},${String(round(position.y))}`;

const ids = (elements: readonly { readonly id: string }[]): string => elements.map(({ id }) => id).join(' ');

export const details = {
  none: (): Detail => ({}),
  element: ({ id }: { readonly id: string }): Detail => ({ id }),
  drag: (
    node: { readonly id: string; readonly position: XY } | null,
    nodes: readonly Parameters<typeof place>[0][],
  ): Detail => ({
    ...(node && { node: place(node) }),
    nodes: nodes.map(place).join(' | '),
  }),
  move: (event: unknown, viewport: { readonly x: number; readonly y: number; readonly zoom: number }): Detail => ({
    byUser: event !== null && event !== undefined,
    x: round(viewport.x),
    y: round(viewport.y),
    zoom: round(viewport.zoom),
  }),
  connectStart: (params: {
    readonly nodeId: string | null;
    readonly handleId: string | null;
    readonly handleType: string | null;
  }): Detail => ({ from: handle({ nodeId: params.nodeId ?? '', id: params.handleId, type: params.handleType }) }),
  connectEnd: ({ isValid, fromHandle, toHandle }: ConnectionResult): Detail => ({
    isValid,
    from: handle(fromHandle),
    to: handle(toHandle),
  }),
  connection: (connection: {
    readonly source: string;
    readonly target: string;
    readonly sourceHandle?: string | null | undefined;
    readonly targetHandle?: string | null | undefined;
  }): Detail => ({
    source: connection.source,
    sourceHandle: connection.sourceHandle ?? null,
    target: connection.target,
    targetHandle: connection.targetHandle ?? null,
  }),
  reconnectStart: (edge: { readonly id: string }, handleType: string): Detail => ({ edge: edge.id, handleType }),
  elements: (nodes: readonly { readonly id: string }[], edges: readonly { readonly id: string }[]): Detail => ({
    nodes: ids(nodes),
    edges: ids(edges),
  }),
  resize: (params: XY & { readonly width: number; readonly height: number }): Detail => ({
    x: round(params.x),
    y: round(params.y),
    width: round(params.width),
    height: round(params.height),
  }),
};
