import type { Dimensions, Viewport } from '@wireloom/kernel';
import type { AgUiContext } from './ag-ui-event';

/** How much of a long selection is named. */
const maxNamed = 50;
const maxLength = 200;

/** Ids in quotation marks: they are data, and may read like a sentence. */
function named(what: string, ids: readonly string[]): string[] {
  if (ids.length === 0) return [];
  const names = ids.slice(0, maxNamed).map((id) => JSON.stringify(id.slice(0, maxLength)));
  const others = ids.length - names.length;
  return [
    `the ${what}${ids.length === 1 ? '' : 's'} ${names.join(', ')}${others > 0 ? ` and ${String(others)} more` : ''}`,
  ];
}

/**
 * The selection in a sentence.
 *
 * @param nodes - the ids of the selected nodes the agent may see
 * @param edges - the ids of the selected edges the agent may see
 */
export function describeSelection(nodes: readonly string[], edges: readonly string[]): AgUiContext {
  const parts = [...named('node', nodes), ...named('edge', edges)];
  const value = parts.length > 0 ? `The user has selected ${parts.join(' and ')}.` : 'Nothing is selected.';
  return { description: 'The selection in the diagram', value };
}

/**
 * The viewport in a sentence, with the coordinates nodes have.
 *
 * @param viewport - the viewport
 * @param size - the size of the flow on the screen, zero while it is not known
 */
export function describeViewport({ x, y, zoom }: Viewport, { width, height }: Dimensions): AgUiContext {
  // `|| 0` for the negative zero.
  const at = (px: number): string => String(Math.round(px / zoom) || 0);
  const scale = `at ${String(Math.round(zoom * 100))} % zoom`;
  const value =
    width > 0 && height > 0
      ? `The user sees the area from x ${at(-x)}, y ${at(-y)} to x ${at(width - x)}, y ${at(height - y)}, ${scale}.`
      : `The view starts at x ${at(-x)}, y ${at(-y)}, ${scale}.`;
  return { description: 'The visible part of the diagram', value };
}
