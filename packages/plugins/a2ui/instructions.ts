import { defaultLimits, type AgentGraphLimits } from './agent-graph';

/** What the instructions depend on. */
export interface InstructionFacts {
  readonly nodeTypes?: object;
  readonly edgeTypes?: object;
  readonly limits?: AgentGraphLimits;
  readonly instructions?: string;
}

const list = (types: object | undefined): string => Object.keys(types ?? {}).join(', ');

/**
 * What an agent has to know to use `Flow`, for its prompt.
 *
 * @param facts - what the application allows
 */
export function instructionsFor({ nodeTypes, edgeTypes, limits, instructions }: InstructionFacts): string {
  const most = { ...defaultLimits, ...limits };
  const [nodes, edges] = [list(nodeTypes), list(edgeTypes)];
  return [
    'Use Flow to show steps, dependencies or relations as a diagram of nodes and edges.',
    `Bind nodes and edges to objects by id in the data model, for example {"nodes":{"a":{"label":"Order"},"b":{"label":"Pack"}},"edges":{"ab":{"source":"a","target":"b"}}}. Then change one label by updating /nodes/a/label.`,
    'Leave x and y out: the nodes are laid out for you. Set direction to LR for a sequence with short labels.',
    'To show a component inside a node, add its id to the children of Flow and name it as the slot of the node.',
    'Labels are plain text without markup.',
    nodes
      ? `Node types besides the default one: ${nodes}.`
      : 'There is one node type, so leave the type of a node out.',
    `Edge types: default, straight, step, smoothstep, simplebezier${edges ? `, ${edges}` : ''}.`,
    `At most ${String(most.nodes)} nodes and ${String(most.edges)} edges.`,
    'An action adds what the user did to its context: onNodeClick nodeId; onConnect source and target; onSelectionChange nodeIds and edgeIds; onNodeMove nodes with id, x and y. After onConnect, add the edge to edges if it is right.',
    ...(instructions ? [instructions] : []),
  ].join('\n');
}
