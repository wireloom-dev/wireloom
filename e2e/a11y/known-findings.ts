/*
 * What the suite finds today and lets pass, each with its reason. It is not a list of rules switched off:
 * every check still runs, and an entry whose finding no longer appears makes the check fail, so that it is
 * removed with the fix. GAPS.md has each gap with its WCAG criterion; the G numbers refer to it.
 */
import { expect } from '@playwright/test';
import type { Mode } from './flow';

/** Fails for a finding nobody knows, and for a known one that is gone. */
export function expectFindings(found: Iterable<string>, known: readonly string[]): void {
  const seen = new Set(found);
  expect({
    unknown: [...seen].filter((finding) => !known.includes(finding)).sort(),
    gone: known.filter((finding) => !seen.has(finding)).sort(),
  }).toEqual({ unknown: [], gone: [] });
}

/** The names of the findings of the scan that are matched by the element and not by the page. */
export const ATTRIBUTION = 'color-contrast: the attribution link';
export const PANEL_TEXT = 'color-contrast: the text of the panel of measurement-race';
export const PAGE_BUTTON = 'color-contrast: a button of the page';
export const EDGE_LABEL = 'color-contrast: the label of an edge';

/**
 * What the scan finds, all of it colour contrast. 4.5 to 1 is required.
 *
 * - G1, the attribution link, upstream's design: #999999 on #ffffff is 2.84 to 1, on #353535 (dark) 4.3 to 1.
 *   axe cannot judge the link where something overlaps it, and then reports nothing: on the page of the
 *   backgrounds (the pattern lies behind it) and of the colour modes (the minimap covers it). Firefox really
 *   applies the forced colours, and there it passes.
 * - G13, the page and not the library: text in a panel of an example that never says what colour scheme it has.
 * - G14, the page and not the library, WebKit in dark mode: a native button of a toolbar or a panel takes the
 *   light text of the flow on the light face of the button, 1.81 to 1.
 * - G15, a fault of the tool, Firefox in dark mode: axe takes the `color` of the SVG text of an edge label
 *   (#000000), which is painted with `fill` (#f8f8f8 on #141414, 17 to 1).
 */
export function scanFindings(page: string, mode: Mode, browser: string): readonly string[] {
  const attributionUnjudged = page === 'backgrounds' || page === 'color-mode';
  const forced = browser === 'firefox' && mode === 'forced-colors';
  const dark = mode === 'dark';
  return [
    ...(attributionUnjudged || forced ? [] : [ATTRIBUTION]),
    ...(dark && page === 'measurement-race' ? [PANEL_TEXT] : []),
    ...(dark &&
    browser === 'webkit' &&
    ['node-toolbar/general', 'components', 'translated', 'measurement-race'].includes(page)
      ? [PAGE_BUTTON]
      : []),
    ...(dark && browser === 'firefox' && page === 'edges/general' ? [EDGE_LABEL] : []),
  ];
}

/**
 * Elements that have the focus and look as they do without it.
 *
 * - G2: a selected node and a selected edge look the same with and without the focus, in every mode. The theme
 *   draws the focus and the selection alike.
 * - G3: in forced-colours mode the browser drops the box shadow, which is the only focus indicator of a node that
 *   can be selected. A node that cannot keeps the outline of the browser.
 */
export function invisibleFocus(
  mode: Mode,
  walkthrough: 'node' | 'edge' | 'controls',
  browser: string,
): readonly string[] {
  // WebKit has no forced colours.
  const forced = mode === 'forced-colors' && browser !== 'webkit';
  if (walkthrough === 'node') return ['selected node a', ...(forced ? ['node a'] : [])];
  if (walkthrough === 'edge') return ['selected edge a-b'];
  return [];
}

/**
 * Interactive elements without an accessible name.
 *
 * - G4: a node is a focusable `group` without a name, unless the application sets `ariaLabel`
 *   (plan/icr/WP-303-names-from-the-message-table.md).
 * - G5: the flow itself has the role `application` and no name (the same request).
 * - G6: the box around the selected nodes takes the focus and has neither a role nor a name (the same request).
 */
export const NAMELESS = ['flow', 'node'] as const;
export const NAMELESS_SELECTION = 'box around the selection';

/**
 * G7: what the library says in English whatever the message table holds
 * (plan/icr/WP-303-names-from-the-message-table.md).
 */
export const NOT_TRANSLATED = [
  'aria-label: Edge from a to b',
  'aria-label: Edge from b to c',
  'aria-label: xyflow attribution',
  'aria-roledescription: edge',
  'aria-roledescription: node',
  // The default name of an added button is the title of its command (G8).
  'button: Delete the selection',
] as const;

/**
 * What still moves with `prefers-reduced-motion: reduce`
 * (plan/icr/WP-303-reduced-motion.md).
 *
 * - G9: the dashes of an animated edge run for ever.
 * - G10: a viewport transition that was asked for with a `duration` is animated all the same.
 */
export const MOTION = ['animation dashdraw on an animated edge', 'viewport transition of the fit view button'] as const;
