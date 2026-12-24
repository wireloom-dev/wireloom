import { validateInput, type JsonSchema, type ValidationResult } from '@wireloom/kernel';

/** The number of characters of an input that comes as text. It is read before the text is parsed. */
const maxTextLength = 200_000;

const refused = (message: string): ValidationResult => ({ ok: false, issues: [{ path: '', message }] });

/**
 * Checks what an agent sent against the schema of the tool. Every tool takes an object, so a string can
 * only be the JSON text of one, as some protocols deliver it.
 *
 * @param schema - the input schema of the tool
 * @param input - anything; nothing at all is an empty object
 * @returns the input with its defaults, as a copy, or what is wrong with it
 */
export function readInput(schema: JsonSchema, input: unknown): ValidationResult {
  if (typeof input !== 'string') return validateInput(schema, input ?? {});
  if (input.length > maxTextLength) return refused(`is too long: at most ${maxTextLength.toString()} characters`);
  let parsed: unknown;
  try {
    parsed = input.trim() === '' ? {} : JSON.parse(input);
  } catch {
    return refused('is a text that is not valid JSON');
  }
  return validateInput(schema, parsed ?? {});
}
