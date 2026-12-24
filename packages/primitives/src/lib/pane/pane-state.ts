import { computed, inject, type Signal } from '@angular/core';
import { FlowOptions, InteractionState, Keymap } from '../contracts';

/** What a drag on the pane means now. */
export interface PaneState {
  readonly draggable: Signal<boolean>;
  readonly dragging: Signal<boolean>;
  readonly selecting: Signal<boolean>;
}

/** Works out what a drag on the pane means, from the options and the keys. Needs the injection context of a flow. */
export function injectPaneState(): PaneState {
  const options = inject(FlowOptions);
  const interaction = inject(InteractionState);
  const keymap = inject(Keymap);
  const panOnDrag = options.get('panOnDrag');
  const selectionOnDrag = options.get('selectionOnDrag');
  const panKey = keymap.isActive('pan');
  const selectionKey = keymap.isActive('selection');
  const pans = computed(() => panKey() || panOnDrag());
  return {
    draggable: computed(() => {
      const buttons = pans();
      return typeof buttons === 'boolean' ? buttons : buttons.includes(0);
    }),
    dragging: interaction.panning,
    selecting: computed(() => selectionKey() || interaction.selecting() || (selectionOnDrag() && pans() !== true)),
  };
}
