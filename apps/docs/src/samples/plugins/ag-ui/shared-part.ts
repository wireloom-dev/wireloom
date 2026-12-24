import type { AgUi, AgUiEvent } from '@wireloom/plugins/ag-ui';

interface Operation {
  readonly op: string;
  readonly path: string;
  readonly from?: string;
  readonly value?: unknown;
}

const prefix = '/diagram';
const isOurs = ({ path, from = path }: Operation): boolean => [path, from].every((each) => each.startsWith(`${prefix}/`));

/** For a state such as `{ diagram: { nodes, edges }, title }`: hands the flow its part of an event. */
export function handleDiagram(agUi: AgUi, event: AgUiEvent) {
  if (event.type === 'STATE_SNAPSHOT') {
    const { diagram } = event.snapshot as { readonly diagram?: unknown };
    return agUi.handle({ ...event, snapshot: diagram });
  }
  if (event.type === 'STATE_DELTA') {
    const delta = (event.delta as readonly Operation[]).filter(isOurs).map(({ path, from, ...operation }) => ({
      ...operation,
      path: path.slice(prefix.length),
      ...(from !== undefined && { from: from.slice(prefix.length) }),
    }));
    return agUi.handle({ ...event, delta });
  }
  return agUi.handle(event);
}
