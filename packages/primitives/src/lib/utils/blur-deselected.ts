import type { SelectionChanges } from '@wireloom/kernel';
import type { ElementRegistry } from '../contracts';

/** As upstream, a node or an edge that a press deselects gives the focus back. */
export function blurDeselected(
  elements: ElementRegistry,
  changes: SelectionChanges,
  kind: 'node' | 'edge',
  id: string,
): void {
  if (changes[`${kind}Changes`].some((change) => change.id === id && !change.selected))
    (elements.elementOf(kind, id) as HTMLElement | SVGElement | null)?.blur();
}
