import { inject } from '@angular/core';
import { typeIssues, type DescribedType, type Edge, type FlowToolIssue, type Node } from '@wireloom/kernel';
import { ElementTypes } from '@wireloom/primitives';
import { AGENT_TOOL_OPTIONS } from './agent-tool-options';

export type ElementKind = 'nodes' | 'edges';

/** What is known of the types of the kit. One that the application has replaced is described by the application. */
const kitTypes: Readonly<Record<ElementKind, Readonly<Record<string, string>>>> = {
  nodes: {
    default: 'A box with data.label.',
    input: 'A box with data.label that edges only leave.',
    output: 'A box with data.label that edges only enter.',
    group: 'A frame for the nodes with its id as parentId. Give it a size.',
  },
  edges: {
    default: 'A curve.',
    step: 'Right angles.',
    smoothstep: 'Right angles with round corners.',
  },
};

/** The types an agent can use, with what is known of them. `undefined` when nobody knows which there are. */
export function injectDescribedTypes(): (kind: ElementKind) => readonly DescribedType[] | undefined {
  const drawn = inject(ElementTypes);
  const told = inject(AGENT_TOOL_OPTIONS, { optional: true })?.types;
  return (kind) => {
    const known = drawn[kind]();
    const described = told?.[kind];
    if (!known && !described) return undefined;
    // One the application describes may be drawn by something nobody has told us about.
    const all = new Map<string, Omit<DescribedType, 'type'>>();
    for (const { type, custom } of known ?? []) {
      const description = custom ? undefined : kitTypes[kind][type];
      all.set(type, description === undefined ? {} : { description });
    }
    for (const [type, about] of Object.entries(described ?? {})) all.set(type, about);
    return Array.from(all, ([type, about]) => ({ type, ...about }));
  };
}

/**
 * What is wrong with the type of an element, and with its `data` when the application says what they hold.
 *
 * @param kind - whether it is a node or an edge
 * @param wanted - what the agent sent
 * @param current - the element as it is now; `undefined` for a new one
 * @returns the issues, with paths from the element
 */
export type TypeIssues = (kind: ElementKind, wanted: object, current?: Node | Edge) => FlowToolIssue[];

/** Checks types by what the flow around the caller can draw. For the adapters of agents. */
export function injectTypeIssues(): TypeIssues {
  const typesOf = injectDescribedTypes();
  return (kind, wanted, current) => {
    const types = typesOf(kind);
    return types ? typeIssues(types, wanted, current) : [];
  };
}
