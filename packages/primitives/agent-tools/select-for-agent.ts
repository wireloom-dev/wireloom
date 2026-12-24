import { inject } from '@angular/core';
import { isSelectable, type Edge, type Node } from '@wireloom/kernel';
import {
  EdgesState,
  FlowCommands,
  FlowOptions,
  FlowTransactions,
  NodesState,
  SelectionState,
  type ElementIds,
  type SkippedElement,
} from '@wireloom/primitives';
import { afterTransaction, notAccepted, unknown } from './graph-edit';

/** What `selection.set` answers an agent. */
export interface SelectionAnswer {
  readonly nodes: string[];
  readonly edges: string[];
  readonly skipped: SkippedElement[];
}

/**
 * Runs `selection.set` for an agent, and tells it what is selected now and what is not. When nothing it
 * asked for can be selected, the selection stays as it is. Runs in the injection context of the flow.
 *
 * @param input - the ids an agent wants to be selected, already checked against the schema
 */
export async function selectForAgent(input: unknown): Promise<SelectionAnswer> {
  const wanted = input as ElementIds;
  const nodes = inject(NodesState);
  const edges = inject(EdgesState);
  const selection = inject(SelectionState);
  const transactions = inject(FlowTransactions);
  const options = inject(FlowOptions);
  const elementsSelectable = options.get('elementsSelectable')();
  const isControlled = options.get('controlled')();
  const skipped: SkippedElement[] = [];

  const only = (kind: string, ids: readonly string[] = [], find: (id: string) => Node | Edge | undefined): string[] =>
    [...new Set(ids)].filter((id) => {
      const element = find(id);
      if (element && isSelectable(element, elementsSelectable)) return true;
      skipped.push({ id, reason: element ? `The ${kind} cannot be selected.` : unknown(kind) });
      return false;
    });
  const possible = {
    nodes: only('node', wanted.nodes, (id) => nodes.node(id)),
    edges: only('edge', wanted.edges, (id) => edges.edge(id)),
  };
  if (skipped.length > 0 && possible.nodes.length + possible.edges.length === 0) return { ...possible, skipped };

  void inject(FlowCommands).execute('selection.set', possible);
  await afterTransaction(transactions);
  // A controlled flow has asked the application, which may take its time.
  if (isControlled) return { ...possible, skipped };
  const selected = (ids: readonly string[], now: readonly string[]): string[] => {
    const known = new Set(now);
    return ids.filter((id) => {
      if (known.has(id)) return true;
      skipped.push({ id, reason: notAccepted });
      return false;
    });
  };
  return {
    nodes: selected(possible.nodes, selection.nodeIds()),
    edges: selected(possible.edges, selection.edgeIds()),
    skipped,
  };
}
