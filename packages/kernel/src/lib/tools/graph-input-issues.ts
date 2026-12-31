import type { Edge, FlowToolIssue, Node } from '../model/index.js';
import { lookIssues } from './agent-looks.js';
import { fullLookIssues, type AgentAccess } from './full-access.js';
import { typeIssues, type DescribedType } from './type-issues.js';

type Kind = 'nodes' | 'edges';
type Lists = Readonly<Partial<Record<Kind, readonly object[]>>>;

/** The diagram an agent wants to change. */
export interface GraphInputContext {
  /** How much the application trusts the agent, `safe` by default. */
  readonly access?: AgentAccess | undefined;
  /** Whether the elements of an input without `add` and `update` are new. */
  readonly isNew: boolean;
  /** The types there are, or `undefined` when nobody knows. */
  readonly types: (kind: Kind) => readonly DescribedType[] | undefined;
  /** The element with an id. */
  readonly find: (kind: Kind, id: string) => Node | Edge | undefined;
}

/**
 * What is wrong with the elements an agent sent, beyond what the schema of the tool can say: how they look, and their
 * types.
 *
 * @param input - lists of nodes and edges, or `add` and `update` with such lists, already checked against the schema
 * @param context - the diagram
 * @returns the issues, with paths from the input
 */
export function graphInputIssues(input: object, { access, isNew, types, find }: GraphInputContext): FlowToolIssue[] {
  const looksOf = access === 'full' ? fullLookIssues : lookIssues;
  const issuesOf = (lists: Lists, prefix: string, areNew: boolean): FlowToolIssue[] =>
    (['nodes', 'edges'] as const).flatMap((kind) =>
      (lists[kind] ?? []).flatMap((element, index) => {
        const current = areNew ? undefined : find(kind, (element as { readonly id: string }).id);
        const known = types(kind);
        return [
          ...looksOf(kind === 'nodes' ? 'node' : 'edge', element),
          // An edit of an element that is not there is skipped, and the result says so.
          ...(known && (areNew || current) ? typeIssues(known, element, current) : []),
        ].map(({ path, message }) => ({ path: `${prefix}/${kind}/${String(index)}${path}`, message }));
      }),
    );
  const { add, update } = input as { readonly add?: Lists; readonly update?: Lists };
  return [
    ...issuesOf(input, '', isNew),
    ...issuesOf(add ?? {}, '/add', true),
    ...issuesOf(update ?? {}, '/update', false),
  ];
}
