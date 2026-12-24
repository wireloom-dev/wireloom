import {
  arrayOf,
  modelSchemas,
  pickProperties,
  validateInput,
  type Edge,
  type JsonSchema,
  type Node,
} from '@wireloom/kernel';
import type { ClipboardContent } from './flow-clipboard';

/*
 * What is in the system clipboard is a text. Any page and any program can write one, so what comes back is checked
 * like the input of an agent before anything reads it.
 */

const type = 'wireloom/elements';
const version = 1;

/** More than a person copies, and little enough to be checked while somebody waits. */
const maxLength = 10_000_000;
const maxElements = 10_000;
const limits = { maxItems: 500_000, maxStringLength: 1_000_000, maxIssues: 1 };
/** Beyond this the numbers of a browser are too coarse to draw with. */
const farthest = 1e7;

/**
 * What a text from outside may not bring along: attributes, which can run a script (`onclick`), styles, which can
 * cover the page and load something, and a selector, which the flow would run.
 */
const refused: ReadonlySet<string> = new Set([
  'domAttributes',
  'style',
  'labelStyle',
  'labelBgStyle',
  'dragHandle',
  'selected',
  'dragging',
  'resizing',
]);

const accepted = (schema: JsonSchema): string[] =>
  Object.keys(schema.properties ?? {}).filter((name) => !refused.has(name));

/** A list of elements. Fields that are not known are let through here and left out by {@link only}. */
const listOf = (schema: JsonSchema): JsonSchema =>
  arrayOf({ ...pickProperties(schema, accepted(schema)), additionalProperties: true }, { maxItems: maxElements });

function only<Element extends object>(element: Element, names: readonly string[]): Element {
  return Object.fromEntries(Object.entries(element).filter(([name]) => names.includes(name))) as Element;
}

/**
 * Writes a content as a text.
 *
 * @returns the text, or `undefined` when the data of the application cannot be written as JSON
 */
export function toText({ nodes, edges }: ClipboardContent): string | undefined {
  try {
    return JSON.stringify({ type, version, nodes, edges });
  } catch {
    // A circular reference, a bigint, or a `toJSON` that throws.
    return undefined;
  }
}

/** What a text was found to be. */
export interface ReadText {
  /** The content, when the text has one that is in order. */
  readonly content?: ClipboardContent;
  /** Why a text that claims to be one was refused. */
  readonly problem?: string;
}

/**
 * Reads a text of unknown origin. It never throws.
 *
 * @param text - the text
 */
export function fromText(text: string): ReadText {
  // Most texts are none of ours, and a long one takes a while to parse.
  if (!text.startsWith('{') || !text.includes(type)) return {};
  if (text.length > maxLength) return { problem: 'it is too long' };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return {};
  }
  if ((value as { type?: unknown }).type !== type) return {};

  const { Node, Edge } = modelSchemas;
  const checked = validateInput(
    {
      type: 'object',
      properties: { type: {}, version: { const: version }, nodes: listOf(Node), edges: listOf(Edge) },
      required: ['version', 'nodes', 'edges'],
    },
    value,
    limits,
  );
  if (!checked.ok) {
    const [issue] = checked.issues;
    return { problem: issue ? `${issue.path} ${issue.message}` : 'it is not in order' };
  }
  const { nodes, edges } = checked.value as { nodes: Node[]; edges: Edge[] };
  if (nodes.some(({ position: { x, y } }) => Math.max(Math.abs(x), Math.abs(y)) > farthest)) {
    return { problem: 'a node is too far away' };
  }
  const [nodeFields, edgeFields] = [accepted(Node), accepted(Edge)];
  return {
    content: { nodes: nodes.map((node) => only(node, nodeFields)), edges: edges.map((edge) => only(edge, edgeFields)) },
  };
}
