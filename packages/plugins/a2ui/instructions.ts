import { lookSchemasOf, type AgentAccess } from '@wireloom/kernel';
import { defaultLimits, type AgentGraphLimits } from './agent-graph';

/** What the instructions depend on. */
export interface InstructionFacts {
  readonly nodeTypes?: object;
  readonly edgeTypes?: object;
  readonly limits?: AgentGraphLimits;
  readonly access?: AgentAccess;
  readonly instructions?: string;
}

/** What only an agent with full access may say. */
const more = (kind: 'node' | 'edge'): string =>
  Object.keys(lookSchemasOf('full')[kind])
    .filter((name) => !Object.hasOwn(lookSchemasOf()[kind], name))
    .join(', ');

const list = (types: object | undefined): string => Object.keys(types ?? {}).join(', ');

/**
 * What an agent has to know to use `Flow`, for its prompt.
 *
 * @param facts - what the application allows
 */
export function instructionsFor({ access, nodeTypes, edgeTypes, limits, instructions }: InstructionFacts): string {
  const most = { ...defaultLimits, ...limits };
  const [nodes, edges] = [list(nodeTypes), list(edgeTypes)];
  return [
    'Use Flow to show steps, dependencies or relations as a diagram of nodes and edges.',
    `Bind nodes and edges to objects by id in the data model, for example {"nodes":{"a":{"label":"Order"},"b":{"label":"Pack"}},"edges":{"ab":{"source":"a","target":"b"}}}. Then change one label by updating /nodes/a/label.`,
    'Leave x and y out: the nodes are laid out for you. Set direction to LR for a sequence with short labels.',
    'To show a component inside a node, add its id to the children of Flow and name it as the slot of the node.',
    'Labels are plain text without markup.',
    `Give a node or an edge a look with style, for example {"style":{"background":"#fff3e0","borderColor":"#ff6b4f"}} for a node and {"style":{"stroke":"#ff6b4f"},"markerEnd":{"type":"arrow","color":"#ff6b4f"}} for an edge. labelStyle and labelBgStyle are for the label of an edge; fill is their colour. ${lookSchemasOf(access).node['style']?.description ?? ''}`,
    ...(access === 'full'
      ? [
          `More fields of a node: ${more('node')}. More fields of an edge: ${more('edge')}. They mean what they mean in a React Flow diagram.`,
        ]
      : []),
    'sourcePosition and targetPosition say on which side of a node its edges start and end: top, right, bottom or left.',
    nodes
      ? `Node types besides the default one: ${nodes}.`
      : 'There is one node type, so leave the type of a node out.',
    `Edge types: default, straight, step, smoothstep, simplebezier${edges ? `, ${edges}` : ''}.`,
    `At most ${String(most.nodes)} nodes and ${String(most.edges)} edges.`,
    'An action adds what the user did to its context: onNodeClick nodeId; onConnect source and target; onSelectionChange nodeIds and edgeIds; onNodeMove nodes with id, x and y. After onConnect, add the edge to edges if it is right.',
    ...(instructions ? [instructions] : []),
  ].join('\n');
}
