import { entry, kernel, prim, primEntry } from './paths.mjs';

// Additional components: secondary entry points of @wireloom/core. Where a component needs
// arithmetic it owns a directory of the kernel, and where it needs a behaviour it owns a directory
// of the primitives, so the headless part is available without the xyflow look.

const base = {
  wave: 4,
  milestone: 'M3',
  role: 'agent',
  kind: 'component',
};

export const wave4 = [
  {
    id: 'WP-201',
    slug: 'background',
    title: 'Background',
    ...base,
    size: 'S',
    deps: ['WP-003', 'WP-103'],
    owns: [entry('background')],
    summary: 'The `<wl-background>` component: dots, lines and cross patterns that follow the viewport.',
    upstream: ['react:additional-components/Background', 'svelte:plugins/Background', 'vue:components/Background', 'tests:background.spec.ts'],
    parity: ['background.spec.ts'],
    deliverables: [
      '`<wl-background>` with inputs `id`, `variant`, `gap`, `size`, `offset`, `lineWidth`, `color`, `bgColor`, `patternClass`, plus host `class` and `style`, and the test id `wl__background`.',
      'Pattern ids unique per flow and per background, so several flows and several backgrounds can coexist on one page.',
      'The pattern geometry (scaled gap, offset, half-cell centring) as pure functions next to the component, with unit tests.',
    ],
    acceptance: [
      'The upstream background spec passes on all three browsers and is recorded in the passing file.',
      'The pattern is in the server HTML and does not change on hydration.',
      'Panning re-evaluates the pattern attributes and nothing else in the component.',
    ],
    notes: ['Upstream skips this spec for Svelte because its background has no offset yet; the Angular component follows React.'],
  },
  {
    id: 'WP-202',
    slug: 'controls',
    title: 'Controls',
    ...base,
    size: 'S',
    deps: ['WP-160', 'WP-180', 'WP-107'],
    owns: [entry('controls')],
    summary: 'The `<wl-controls>` panel with zoom, fit-view and interactivity buttons, and `<wl-control-button>` for custom buttons. Every button runs a command: `viewport.zoomIn`, `viewport.zoomOut`, `viewport.fitView` and `flow.setInteractive`.',
    upstream: ['react:additional-components/Controls', 'svelte:plugins/Controls', 'vue:components/Controls'],
    deliverables: [
      '`<wl-controls>` with inputs `showZoom`, `showFitView`, `showInteractive`, `fitViewOptions`, `position`, `orientation`, `ariaLabel` and outputs `(zoomIn)`, `(zoomOut)`, `(fitView)`, `(interactiveChange)`; projected content for extra buttons. The test id is `wl__controls`.',
      '`<wl-control-button>`, optionally bound to a command id: its disabled state follows `canExecute`.',
      'Labels from the message table; the zoom buttons are disabled at the zoom limits.',
    ],
    acceptance: [
      'Component tests cover every button, the disabled states and the interactivity toggle.',
      'Usable by keyboard only; axe reports no violation.',
    ],
    notes: ['The interactivity toggle sets `nodesDraggable`, `nodesConnectable` and `elementsSelectable` together, as upstream.'],
  },
  {
    id: 'WP-203',
    slug: 'minimap',
    title: 'MiniMap',
    ...base,
    size: 'M',
    deps: ['WP-101', 'WP-103', 'WP-104', 'WP-180'],
    owns: [entry('minimap'), ...kernel('minimap')],
    summary:
      'The `<wl-minimap>` component. The view box and the pan and zoom arithmetic of upstream `XYMinimap` become pure kernel functions; panning and zooming through the minimap are two gestures on the input pipeline.',
    upstream: ['system:xyminimap', 'react:additional-components/MiniMap', 'svelte:plugins/Minimap', 'vue:components/MiniMap'],
    deliverables: [
      'Kernel `minimap`: the view box from the node bounds and the viewport, the scale between minimap and flow, and the viewport that results from a pan or a zoom on the minimap (`inversePan`, `zoomStep`, the upstream pan scale).',
      '`<wl-minimap>` with inputs `nodeColor`, `nodeStrokeColor`, `nodeClass`, `nodeBorderRadius`, `nodeStrokeWidth`, `bgColor`, `maskColor`, `maskStrokeColor`, `maskStrokeWidth`, `maskBorderRadius`, `position`, `pannable`, `zoomable`, `inversePan`, `zoomStep`, `offsetScale`, `width`, `height`, `ariaLabel` and outputs `(minimapClick)`, `(nodeClick)`, `(nodeDoubleClick)`, `(nodeMouseEnter)`, `(nodeMouseMove)`, `(nodeMouseLeave)`. React reads the size of the minimap from its `style` prop, Svelte and Vue have `width` and `height`; here they are inputs with the upstream defaults of 200 and 150. The test id is `wl__minimap`.',
      'Custom node rendering with `nodeComponent` and `<ng-template wlMiniMapNode let-node>`; the SVG namespace rules of WP-120 apply.',
      'The minimap pan and zoom gestures, registered with the pipeline while a pannable or zoomable minimap exists.',
    ],
    acceptance: [
      'The kernel functions agree with the arithmetic of upstream `XYMinimap` on generated input; component tests cover panning, zooming and both custom node mechanisms.',
      'The static minimap is in the server HTML when node dimensions are known.',
      'With 10k nodes a node move re-renders one minimap node.',
    ],
    notes: ['Svelte Flow makes the minimap pannable and zoomable by default; React and Vue do not. The default is off.'],
  },
  {
    id: 'WP-204',
    slug: 'node-resizer',
    title: 'Node resizer',
    ...base,
    size: 'M',
    deps: ['WP-110', 'WP-104', 'WP-029'],
    owns: [entry('node-resizer'), ...prim('resize')],
    summary:
      'Resizing nodes: the resize gesture and the headless `wlResizeControl` directive in the primitives, and the `<wl-node-resizer>` and `<wl-node-resize-control>` components with the xyflow look in the kit.',
    upstream: ['system:xyresizer', 'react:additional-components/NodeResizer', 'svelte:plugins/NodeResizer', 'vue:components/NodeResizer'],
    deliverables: [
      'The resize gesture on the kernel session of WP-029, as one live transaction per resize.',
      '`wlResizeControl`: turns any element into a resize control for a direction, with the constraints as inputs.',
      '`<wl-node-resizer>` with inputs `nodeId`, `color`, `handleClass`, `handleStyle`, `lineClass`, `lineStyle`, `isVisible`, `minWidth`, `minHeight`, `maxWidth`, `maxHeight`, `keepAspectRatio`, `autoScale`, `shouldResize` and outputs `(resizeStart)`, `(resize)`, `(resizeEnd)`.',
      '`<wl-node-resize-control>` with `position`, `variant`, `resizeDirection`.',
    ],
    acceptance: [
      'Component tests cover every handle and line, aspect ratio, minimum and maximum, the `shouldResize` veto, and resizing a parent with children.',
      'Works inside a custom node without passing `nodeId` (taken from the node context).',
      'A resize is one transaction and one undo step; cancelling restores the start size and position.',
    ],
    notes: ['The stylesheet rules for the resizer are part of the fork owned by WP-002.'],
  },
  {
    id: 'WP-205',
    slug: 'node-toolbar',
    title: 'Node toolbar',
    ...base,
    size: 'S',
    deps: ['WP-003', 'WP-110', 'WP-121', 'WP-103'],
    owns: [entry('node-toolbar'), ...kernel('toolbars/node')],
    summary: 'The `<wl-node-toolbar>` component: content rendered outside the node, unscaled, positioned next to one or several nodes.',
    upstream: ['react:additional-components/NodeToolbar', 'svelte:plugins/NodeToolbar', 'vue:components/NodeToolbar', 'system:utils/node-toolbar.ts', 'tests:node-toolbar.spec.ts'],
    parity: ['node-toolbar.spec.ts'],
    deliverables: [
      'Kernel `toolbars/node`: `getNodeToolbarTransform` as a pure function of node bounds, viewport, position, offset and alignment.',
      '`<wl-node-toolbar>` with inputs `nodeId` (one id or several), `isVisible`, `position`, `offset`, `align`, rendered through the portal registry.',
    ],
    acceptance: [
      'The upstream node-toolbar spec passes on all three browsers and is recorded in the passing file.',
      'The kernel function agrees with upstream on generated input (differential test).',
      'Hydration-safe when declared inside a custom node.',
    ],
    notes: ['The three upstream frameworks compute the toolbar z-index differently. Follow React.'],
  },
  {
    id: 'WP-206',
    slug: 'edge-toolbar',
    title: 'Edge toolbar',
    ...base,
    size: 'S',
    deps: ['WP-120', 'WP-121'],
    owns: [entry('edge-toolbar'), ...kernel('toolbars/edge')],
    summary: 'The `<wl-edge-toolbar>` component: unscaled content anchored to a point of an edge.',
    upstream: ['react:additional-components/EdgeToolbar', 'svelte:plugins/EdgeToolbar', 'vue:components/EdgeToolbar', 'system:utils/edge-toolbar.ts'],
    deliverables: [
      'Kernel `toolbars/edge`: `getEdgeToolbarTransform` as a pure function.',
      '`<wl-edge-toolbar>` with inputs `edgeId`, `x`, `y`, `isVisible`, `alignX`, `alignY`, `selectEdgeOnClick`.',
    ],
    acceptance: [
      'Component tests cover the nine alignments, the visibility rules and use inside a custom edge without `edgeId`.',
      'The kernel function agrees with upstream on generated input (differential test).',
      'Hydration-safe when declared inside a custom edge.',
    ],
    notes: [],
  },
  {
    id: 'WP-207',
    slug: 'testing-harnesses',
    title: 'Testing entry points for consumers',
    ...base,
    size: 'M',
    deps: ['WP-130', 'WP-140'],
    owns: [entry('testing'), primEntry('testing')],
    summary:
      'Ship `@wireloom/core/testing` and `@wireloom/primitives/testing` so applications can test their flows: harnesses that do not depend on internal class names, a driver that feeds samples to the input pipeline, and a manual clock.',
    upstream: ['tests:utils.ts'],
    deliverables: [
      'Harnesses for the flow, nodes, edges and handles (lookup by id, selection state, position, connect, drag, delete), for the kit and for flows written with the headless directives.',
      'The sample driver and the manual clock of the runtime as public testing API: drag, pan, zoom, marquee and keyboard without a real browser, deterministic in time.',
      '`provideWireloomTesting()`: deterministic ids, transitions that jump, synchronous measurement with configurable node sizes and handle positions, so edges have end points without a layout engine.',
    ],
    acceptance: [
      'The examples app has at least one consumer-style test per harness that uses only the public testing API.',
      'The entry points have no dependency on Playwright or Vitest; an optional peer on `@angular/cdk` is allowed for the harness base classes.',
      'A drag test written with the driver passes under jsdom and in a real browser without change.',
    ],
    notes: [],
  },
];
