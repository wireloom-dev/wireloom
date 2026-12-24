// Methods of the flow instance a scenario can call, as plain data, so that both applications and a recording
// understand them. The names are the same in both libraries.
import { details } from './details';
import { round } from './probe';
import type { FitSettings, XY } from './settings';

interface Rectangle extends XY {
  readonly width: number;
  readonly height: number;
}
interface Element {
  readonly id: string;
}
interface Timed {
  readonly duration?: number;
}

/** The part of the instance that is called, with plain arguments. */
export interface Methods {
  setViewport(viewport: XY & { readonly zoom: number }, options?: Timed): Promise<boolean>;
  setCenter(x: number, y: number, options?: Timed & { readonly zoom?: number }): Promise<boolean>;
  zoomTo(zoom: number, options?: Timed): Promise<boolean>;
  fitBounds(bounds: Rectangle, options?: Timed & { readonly padding?: number }): Promise<boolean>;
  fitView(options?: Timed & FitSettings): Promise<boolean>;
  deleteElements(elements: { nodes?: Element[]; edges?: Element[] }): Promise<{
    deletedNodes: readonly Element[];
    deletedEdges: readonly Element[];
  }>;
  getIntersectingNodes(area: Element | Rectangle, partially?: boolean): readonly Element[];
  getNode(id: string): { readonly position: XY; readonly data: unknown } | undefined;
  updateNode(
    id: string,
    update: { position?: XY; hidden?: boolean; data?: Record<string, unknown> },
    options?: { replace: boolean },
  ): void;
  updateNodeData(id: string, data: Record<string, unknown>, options?: { replace: boolean }): void;
}

/** One call. */
export type Call = {
  [Method in keyof Methods]: { readonly method: Method; readonly args: Parameters<Methods[Method]> };
}[keyof Methods];

/** Calls the method and tells what it returned as an event, when a promise has settled. */
export async function perform(
  flow: Methods,
  { method, args }: Call,
  tell: (name: string, detail: Readonly<Record<string, unknown>>) => void,
): Promise<void> {
  const answer = (flow[method] as (...args: readonly unknown[]) => unknown).apply(flow, args);
  if (answer !== undefined) tell('returned', { method, ...describe(await Promise.resolve(answer)) });
}

function describe(answer: unknown): Readonly<Record<string, unknown>> {
  if (Array.isArray(answer)) return details.elements(answer as Element[], []);
  if (typeof answer !== 'object' || answer === null) return { answer };
  if ('deletedNodes' in answer) {
    const { deletedNodes, deletedEdges } = answer as Awaited<ReturnType<Methods['deleteElements']>>;
    return details.elements(deletedNodes, deletedEdges);
  }
  const { position, data } = answer as NonNullable<ReturnType<Methods['getNode']>>;
  return { x: round(position.x), y: round(position.y), data };
}
