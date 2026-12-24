/* The two answers of a tool call, in the shape the kernel model fixes. */
import type { FlowToolErrorCode, FlowToolIssue, FlowToolRefusal, FlowToolSuccess } from '../model/index.js';

/**
 * The answer of a call that did what it was asked.
 *
 * @param result - what the tool returns, as plain data
 */
export function toolResult<Result>(result: Result): FlowToolSuccess<Result> {
  return { ok: true, result };
}

/**
 * The answer of a call that did nothing.
 *
 * @param code - why
 * @param message - what the agent can do about it, written for a model. Never the text of an exception
 * @param issues - the parts of the input that caused it, when they are known
 * @example
 * ```ts
 * const checked = validateInput(schema, input);
 * if (!checked.ok) return toolRefusal('invalid-input', 'The input does not match the schema.', checked.issues);
 * ```
 */
export function toolRefusal(
  code: FlowToolErrorCode,
  message: string,
  issues?: readonly FlowToolIssue[],
): FlowToolRefusal {
  return { ok: false, error: issues ? { code, message, issues } : { code, message } };
}
