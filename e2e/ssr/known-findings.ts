/*
 * What a page does on purpose and another one must not: a page of the examples that shows a warning, or that adds a
 * node once it is ready. None of them is a fault of the libraries. Every check still runs, and an entry whose finding
 * no longer appears makes the check fail.
 */
import { expect } from '@playwright/test';
import type { Hydration } from './expect-hydrates';

/** Fails for a finding nobody knows, and for a known one that is gone. */
export function expectFindings(found: Iterable<string>, known: readonly string[]): void {
  const seen = new Set(found);
  expect({
    unknown: [...seen].filter((finding) => !known.includes(finding)).sort(),
    gone: known.filter((finding) => !seen.has(finding)).sort(),
  }).toEqual({ unknown: [], gone: [] });
}

/**
 * What Angular says in a development build instead of NG0502, "unable to locate a node using the path …": it
 * fails while it reports that.
 */
const LOST_ITS_WAY = 'ERROR Expecting instance of DOM Element';

/** The findings of a hydration, each as one line. */
export function findingsOf(hydration: Partial<Hydration>): string[] {
  // Whether Angular then leaves the page as it was or builds a part of it anew depends on where it happened.
  if (hydration.problems?.includes(LOST_ITS_WAY)) return [DOES_NOT_HYDRATE];
  return Object.entries(hydration).flatMap(([kind, all]) => all.map((one) => `${kind}: ${one}`));
}

/** Whatever the error, Angular has given up on the page. */
export const DOES_NOT_HYDRATE = 'the page does not hydrate';

/** What development mode says once in a browser without WebMCP, on purpose; e2e/agents/no-webmcp.spec.ts asks for it. */
const NO_WEBMCP =
  'problems: [Wireloom] webmcp-unavailable: WebMCP is not available, so no tool is registered. ' +
  'It needs a browser that has it, and https or localhost.';

/** Every element of an edge with a label. */
const replacedEdge = (id: string): string[] =>
  [
    'circle wl-reconnect-anchor',
    'g angular-flow__edge-textwrapper',
    'g wl-edge',
    'path angular-flow__edge-interaction',
    'path angular-flow__edge-path',
    'rect angular-flow__edge-textbg',
    'text angular-flow__edge-text',
  ].map((part) => `replaced: ${id}: ${part}`);

/** What Lit says once in a development build. The renderer of A2UI brings it. */
const LIT_IN_DEVELOPMENT =
  'problems: Lit is in dev mode. Not recommended for production! See https://lit.dev/msg/dev-mode for more information.';

export const KNOWN: Readonly<Record<string, readonly string[]>> = {
  // The pages themselves: one adds a node once it is ready, one shows that an edge without its nodes is reported.
  'examples/nesting': ['9 nodes from the server, 10 now'],
  'examples/measurement-race': ['problems: [Wireloom] missing-node: The source node "a" of edge "a-b" does not exist.'],
  'examples/agent-assistant': [NO_WEBMCP],
  'examples/agent-confirm-delete': [NO_WEBMCP],
  'examples/agent-tools': [NO_WEBMCP],
  'examples/agent-two-flows': [NO_WEBMCP],
  'examples/a2ui-answer': [LIT_IN_DEVELOPMENT],
  'examples/a2ui-cards': [LIT_IN_DEVELOPMENT],
  'examples/a2ui-stream': [LIT_IN_DEVELOPMENT],

  // A custom element does nothing on the server and starts in the browser (US-414-03).
  'examples/elements-plain-host': ['0 nodes from the server, 3 now'],

  // Angular does not hydrate a component with a shadow root, it draws it again. The new nodes are in the shadow root,
  // where this suite does not look; e2e/examples/shadow-root.spec.ts does.
  'examples/shadow-root-editor': [
    '3 nodes from the server, 0 now',
    ...[
      '1-done-null-source: wl-handle wl-handle',
      '1-done-null-target: wl-handle wl-handle',
      '1-idea-bottom-source: wl-handle wl-handle',
      '1-idea-left-target: wl-handle wl-handle',
      '1-idea-right-source: wl-handle wl-handle',
      '1-idea-top-target: wl-handle wl-handle',
      '1-plan-null-source: wl-handle wl-handle',
      '1-plan-null-target: wl-handle wl-handle',
      'button',
      'div',
      'div angular-flow__edgelabel-renderer',
      'div angular-flow__nodes',
      'div angular-flow__renderer',
      'div angular-flow__viewport-back',
      'div angular-flow__viewport-portal',
      'div wl-edge-layer',
      'div wl-pane',
      'div wl-viewport',
      'done: div wl-node',
      'idea: div wl-node',
      'idea: div wl-shape-text',
      'idea: path wl-shape-outline',
      'idea: span wl-shape-label',
      'idea: svg',
      'idea: wl-node-resizer',
      'idea: wl-shape-node',
      'plan: div wl-node',
      'svg',
      'wire-loom wl-flow',
      'wl-edge-point-controls',
      'wl-helper-lines-view',
      'wl-panel angular-flow__panel',
    ].map((part) => `replaced: ${part}`),
  ],

  // A canvas takes over the edges after the hydration, and their SVG goes (ADR-0023). Nodes stay what they were.
  'examples/canvas-edges': ['replaced: svg', ...['1', '2', '3', '4'].flatMap(replacedEdge)],
  'examples/canvas-level-of-detail': ['replaced: svg'],
  'examples/webgl-edges': [
    'replaced: svg',
    ...Array.from({ length: 200 }, (_, id) =>
      ['g wl-edge', 'path angular-flow__edge-interaction', 'path angular-flow__edge-path'].map(
        (part) => `replaced: ${String(id)}: ${part}`,
      ),
    ).flat(),
  ],
};
