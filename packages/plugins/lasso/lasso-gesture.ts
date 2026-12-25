import { DestroyRef, inject, untracked } from '@angular/core';
import { SelectionMode, type XYPosition } from '@wireloom/kernel';
import {
  gesturePriorities,
  injectFlowRuntime,
  type FlowGesture,
  type GestureClaim,
  type GestureSession,
  type PointerSample,
} from '@wireloom/primitives';
import { injectPreview } from './drawn-line';
import { boundsOf, isInLasso, pathThrough } from './geometry';
import { alongside, yieldsTo } from './tool';

/** How the lasso gets on with the marquee. */
export type LassoMode = 'replace' | 'complement';

/** What every lasso of a flow shares. Call it in the injection context of the flow. */
export function injectLassoGestures(): Readonly<Record<LassoMode, FlowGesture>> {
  const runtime = injectFlowRuntime();
  const preview = injectPreview();
  const destroyRef = inject(DestroyRef);
  const { events, keymap, nodes: states, options, selection, spatial, edges, transactions } = runtime;
  const selectionKey = keymap.isActive('selection');
  const panKey = keymap.isActive('pan');
  const multiKey = keymap.isActive('multi-selection');

  /**
   * Whether the multi-selection key is held. The keymap does not see it once the selection key is down, because a
   * key code is matched with no other key held, so the modifiers of the release count as well.
   */
  const adds = ({ modifiers: { shift, control, alt, meta } }: PointerSample): boolean => {
    const held: Partial<Record<string, boolean>> = {
      Mod: control || meta,
      Shift: shift,
      Control: control,
      Alt: alt,
      Meta: meta,
    };
    return multiKey() || [options.get('multiSelectionKeyCode')() ?? []].flat().some((key) => held[key]);
  };

  /** The nodes the line goes around and their edges. The spatial index gives the ones near it. */
  const select = (polygon: readonly XYPosition[], add: boolean, gesture: string): void => {
    const partially = options.get('selectionMode')() === SelectionMode.Partial;
    const nodes = spatial.nodeIndex
      .search(boundsOf(polygon), true)
      // Nodes that were never rendered or are dragged are in every answer of the index, as upstream.
      .filter(({ rect }) => isInLasso(rect, polygon, partially))
      .map(({ id }) => id)
      // From the state, because an entry makes its `value` when it is read.
      .filter((id) => {
        const node = states.node(id);
        return node && !node.hidden && node.selectable !== false;
      });
    // One pass over the edges. Asking for the connections of each node makes a signal for each.
    const inside = new Set(nodes);
    const attached = edges.list().filter(({ source, target }) => inside.has(source) || inside.has(target));
    const found = { nodes, edges: attached.map(({ id }) => id).filter((id) => edges.edge(id)?.selectable !== false) };
    transactions.transact(
      () => {
        if (add) selection.select(found);
        else selection.replace(found);
      },
      { origin: 'user', gesture },
    );
  };

  const draw = (name: string, from: PointerSample, crossed: PointerSample): GestureSession => {
    const polygon = [from.flow, crossed.flow];
    const hadBox = untracked(selection.boxActive);
    const line = preview({
      kind: 'wl-lasso-line',
      fill: 'var(--xy-selection-background-color, rgba(0, 89, 220, 0.08))',
      stroke: 'var(--xy-theme-selected, #0059dc)',
      width: 1 / untracked(runtime.viewport.viewport).zoom,
      dash: String(4 / untracked(runtime.viewport.viewport).zoom),
    });
    line.draw(pathThrough(polygon, true));
    selection.setBoxActive(false);
    events.emit('selectionStart', crossed.event);
    return {
      move: ({ flow }) => {
        polygon.push(flow);
        line.draw(pathThrough(polygon, true));
      },
      end: (sample) => {
        polygon.push(sample.flow);
        line.remove();
        select(
          polygon,
          untracked(() => adds(sample)),
          name,
        );
        selection.setBoxActive(untracked(selection.nodeIds).length > 0);
        events.emit('selectionEnd', sample.event);
      },
      cancel: () => {
        // A flow ends its gestures before it goes. One that is gone has nothing left to restore.
        if (destroyRef.destroyed) return;
        line.remove();
        selection.setBoxActive(hadBox);
        events.emit('selectionEnd', crossed.event);
      },
    };
  };

  /**
   * As a replacement the gesture has the name of the marquee, so the rules of the input give it the presses the
   * marquee would get. Beside it there is no rule: the lasso takes a drag on the empty canvas, and leaves the one
   * with the selection key to the marquee.
   */
  const lasso = (mode: LassoMode): FlowGesture => {
    const name = mode === 'replace' ? 'marquee' : 'lasso';
    const takes = ({ button, isPrimary, target }: PointerSample): boolean => {
      if (button !== 0 || !options.get('elementsSelectable')()) return false;
      if (mode === 'replace') return !target.boundaries.has('nokey');
      const { kind } = target.part;
      return (
        isPrimary &&
        (kind === 'pane' || kind === 'root') &&
        !target.boundaries.has('nopan') &&
        !target.boundaries.has('nokey') &&
        !selectionKey() &&
        !panKey()
      );
    };
    return {
      name,
      priority: mode === 'replace' ? gesturePriorities.marquee : gesturePriorities.marquee + 1,
      alongside,
      yieldsTo: yieldsTo(name),
      recognize(sample: PointerSample): GestureClaim | null {
        return untracked(() =>
          takes(sample)
            ? {
                threshold: { distance: selectionKey() ? 0 : Math.max(0, options.get('paneDragThreshold')()) },
                start: (crossed: PointerSample) => draw(name, sample, crossed),
              }
            : null,
        );
      },
    };
  };

  return { replace: lasso('replace'), complement: lasso('complement') };
}
