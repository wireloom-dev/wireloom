import type { Tree } from './host';

export type JsonObject = Record<string, unknown>;

export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export interface JsonFile {
  readonly value: JsonObject;
  /**
   * Writes the value back with the indentation, line ends, final newline and byte order mark it had. A
   * file with comments would lose them, so it is not written: this throws, and says what to do.
   */
  save(): void;
}

/** A string, which stays; or a comment or a comma before a closing bracket, which the CLI allows. */
const RELAXED = /("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\/|,(?=\s*[}\]])/g;

function parse(text: string): { readonly value: unknown; readonly plain: boolean } | undefined {
  try {
    return { value: JSON.parse(text), plain: true };
  } catch {
    try {
      // Comments go first: a comma may stand in front of one.
      const bare = text.replace(RELAXED, (match, string?: string) => string ?? (match === ',' ? match : ''));
      return { value: JSON.parse(bare.replace(RELAXED, (_, string?: string) => string ?? '')), plain: false };
    } catch {
      return undefined;
    }
  }
}

/**
 * Reads a JSON file that may be changed.
 *
 * @param byHand - what the user does instead, for the message
 */
export function readJsonFile(tree: Tree, path: string, byHand: string): JsonFile {
  const source = tree.read(path)?.toString();
  if (source === undefined) throw new Error(`${path} was not found. ${byHand}`);
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : '';
  const text = source.slice(bom.length);
  const parsed = parse(text);
  const value = parsed?.value;
  if (!isObject(value)) throw new Error(`${path} cannot be read as a JSON object. ${byHand}`);
  const indent = /\n([ \t]+)/.exec(text)?.[1] ?? '  ';
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const end = text.endsWith('\n') ? eol : '';
  return {
    value,
    save: () => {
      if (!parsed?.plain) throw new Error(`${path} has comments, so it was not changed. ${byHand}`);
      tree.overwrite(path, bom + JSON.stringify(value, null, indent).replaceAll('\n', eol) + end);
    },
  };
}
