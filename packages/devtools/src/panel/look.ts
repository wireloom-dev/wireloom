/*
 * The look of the panel. It is bound to the elements and not in a stylesheet, so that there is nothing to import, and
 * nothing that stays behind in a production build.
 *
 * A call that is marked as pure, because a build does not leave out a text that is put together from others.
 */
function createLook() {
  const border = '1px solid light-dark(#d0d7de, #4a4f57)';
  const muted = 'light-dark(#57606a, #b1bac4)';
  const cell = `padding: 3px 8px 3px 0; border-bottom: ${border}; text-align: left; vertical-align: top; overflow-wrap: anywhere`;
  const button =
    'font: inherit; color: inherit; background: light-dark(#f3f4f6, #2d3139); border-radius: 4px; cursor: pointer';
  return {
    panel: `display: block; box-sizing: border-box; max-width: 100%; color: light-dark(#1f2328, #e6edf3); font: 12px/1.5 system-ui, sans-serif; text-align: left`,
    box: `display: block; box-sizing: border-box; width: var(--wl-devtools-width, 380px); max-width: 100%; margin-top: 4px; background: light-dark(#fff, #1b1e24); border: ${border}; border-radius: 6px; overflow: hidden`,
    button: `${button}; padding: 3px 8px; border: ${border}`,
    tabs: `display: flex; flex-wrap: wrap; gap: 2px; padding: 4px; border-bottom: ${border}`,
    tab: `${button}; padding: 3px 7px; border: 1px solid transparent; background: none`,
    chosenTab: `${button}; padding: 3px 7px; border: 1px solid transparent; background: light-dark(#0b57d0, #a8c7fa); color: light-dark(#fff, #062e6f)`,
    content: 'height: var(--wl-devtools-height, 320px); box-sizing: border-box; padding: 8px; overflow: auto',
    bar: 'display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 6px',
    field: `flex: 1; min-width: 120px; box-sizing: border-box; font: inherit; color: inherit; background: light-dark(#fff, #0f1115); padding: 3px 6px; border: 1px solid light-dark(#6e7781, #8b949e); border-radius: 4px`,
    list: 'list-style: none; margin: 0; padding: 0',
    item: `border-bottom: ${border}; padding: 3px 0`,
    row: 'display: block; width: 100%; font: inherit; color: inherit; background: none; border: 0; padding: 2px 4px; text-align: left; cursor: pointer; overflow-wrap: anywhere',
    chosenRow:
      'display: block; width: 100%; font: inherit; color: inherit; background: light-dark(#ddf4ff, #1c3a5e); border: 0; padding: 2px 4px; text-align: left; cursor: pointer; overflow-wrap: anywhere',
    muted: `margin: 0; color: ${muted}`,
    second: `display: block; color: ${muted}`,
    value:
      'margin: 4px 0; padding: 6px; background: light-dark(#f6f8fa, #0f1115); border-radius: 4px; font: 11px/1.45 ui-monospace, monospace; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text',
    table: 'width: 100%; border-collapse: collapse',
    head: `${cell}; color: ${muted}; font-weight: 600`,
    cell,
    overlay:
      'position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%); z-index: 6; padding: 3px 8px; border-radius: 4px; background: #1f2328; color: #fff; font: 11px/1.4 ui-monospace, monospace; white-space: nowrap; pointer-events: none',
  };
}

export const look = /* @__PURE__ */ createLook();
