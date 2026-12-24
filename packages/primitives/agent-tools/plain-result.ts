import { projectNode, validateInput, type FlowToolIssue, type JsonValue } from '@wireloom/kernel';

/** Any plain data. The limits only end what has no end; how much a tool returns is its own business. */
const anything = {};
const limits = { maxDepth: 64, maxItems: 1_000_000, maxStringLength: 10_000_000 };

/**
 * The result of a command as plain data, for an agent. The command has done its work, so a result that is
 * not plain data is no reason to call it a failure: those parts are left out, as they are of a node.
 *
 * @param value - what the command returned; nothing becomes `null`
 * @param report - hears which parts are not plain data
 */
export function plainResult(value: unknown, report: (issues: readonly FlowToolIssue[]) => void): JsonValue {
  if (value === undefined) return null;
  const checked = validateInput(anything, value, limits);
  if (checked.ok) return checked.value as JsonValue;
  report(checked.issues);
  const { data } = projectNode({ id: '', position: { x: 0, y: 0 }, data: { value } });
  return (data as { readonly value?: JsonValue }).value ?? null;
}
