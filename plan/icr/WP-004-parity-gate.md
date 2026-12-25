# WP-004: list component props and the rest of the Vue instance in features.mjs, and run the upstream checks in `pnpm verify`

Status: done
Requested by: agent-004 on 2026-12-23
Blocks: a green `node tools/upstream/parity.mjs` (US-004-04); without part 2 the checks of WP-004 are not enforced by CI

## Need
The parity check of WP-004 compares `upstream/api.json` with `plan/manifest/features.mjs`. It is red today, and
rightly so: the matrix has no rows for component props at all, and misses 24 members of the Vue Flow instance and two
events of `VueFlow`, 679 names over the three packages. `plan/manifest` and `package.json` are shared paths.

## Smallest change that would work
**1. `plan/manifest/features.mjs`**, then `pnpm plan:render`. The Angular names come from the briefs of the work
packages where they name them, and are proposals elsewhere; the check reads only the first column. With these rows
`node tools/upstream/parity.mjs` and `node tools/plan/validate.mjs` pass (tried on a copy).

Add to the rows of `flow-extras`:

```js
      row('vue: viewportChangeStart / viewportChangeEnd events', '(moveStart) / (moveEnd)', 'WP-103', 'Same moments, React names kept.'),
```

Add to the rows of `instance-extras`:

```js
      row('vue: addSelectedNodes / addSelectedEdges / removeSelectedNodes / removeSelectedEdges / resetSelectedElements', 'the selection commands', 'WP-140'),
      row('vue: updateConnection / cancelConnection', 'the connect gesture; its cancel', 'WP-130'),
      row('vue: panBy', 'the command `viewport.panBy`', 'WP-103'),
      row('vue: setMinZoom / setMaxZoom / setTranslateExtent / setPaneDragThreshold', 'the inputs of the same name', 'WP-103'),
      row('vue: setNodeExtent', '[nodeExtent]', 'WP-101'),
      row('vue: setState / reset', 'inputs, and `inject(FlowOptions)`', 'WP-100'),
      row('vue: updateNodeInternals / updateNodeDimensions', 'injectUpdateNodeInternals()', 'WP-105'),
      row('vue: updateNodePositions', 'the command `selection.move`', 'WP-150'),
      row('vue: reconnectEdge', 'reconnectEdge from the kernel', 'WP-023'),
      row('vue: id / emits / viewport', 'the flow id, the outputs and `getViewport()`', 'WP-170'),
```

Add a group after `components`:

```js
  {
    id: 'component-props',
    title: 'Component props and events (`Component: prop, prop`)',
    rows: [
      row('Handle: id, type, position, isConnectable, isConnectableStart, isConnectableEnd, isValidConnection', 'inputs of the same name', 'WP-125'),
      row('Handle: onConnect', '(connect)', 'WP-125'),
      row('svelte: Handle: ondisconnect', '(disconnect)', 'WP-125'),
      row('vue: Handle: disconnect', '(disconnect)', 'WP-125'),
      row('Panel: position', '[position]', 'WP-180'),
      row('svelte: Panel: data-message, data-testid', 'attributes of the element', 'WP-180'),
      row('vue: Panel: label', '`aria-label` on the element', 'WP-180'),
      row('ReactFlowProvider: initialNodes, initialEdges, initialWidth, initialHeight, initialMinZoom, initialMaxZoom, initialFitViewOptions', 'inputs of the same name on <wl-flow-provider>', 'WP-100'),
      row('svelte: ViewportPortal: target', '[target]', 'WP-121'),
      row('svelte: EdgeLabel: x, y, width, height, transparent, selectEdgeOnClick', 'inputs of the same name', 'WP-121'),
      row('svelte: EdgeReconnectAnchor: type, position, size, dragThreshold, reconnecting', 'inputs of the same name', 'WP-131'),
      row('BaseEdge: id, path, label, labelX, labelY, labelStyle, labelShowBg, labelBgStyle, labelBgPadding, labelBgBorderRadius, markerStart, markerEnd, interactionWidth', 'inputs of the same name', 'WP-120'),
      row('EdgeText: x, y, label, labelStyle, labelShowBg, labelBgStyle, labelBgPadding, labelBgBorderRadius', 'inputs of the same name', 'WP-120'),
      row('BezierEdge, SimpleBezierEdge, SmoothStepEdge, StepEdge, StraightEdge: id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, sourceHandleId, targetHandleId', 'the edge context, `injectEdgeContext()`', 'WP-120'),
      row('BezierEdge, SimpleBezierEdge, SmoothStepEdge, StepEdge, StraightEdge: label, labelStyle, labelShowBg, labelBgStyle, labelBgPadding, labelBgBorderRadius, markerStart, markerEnd, interactionWidth, pathOptions', 'fields of the edge', 'WP-120'),
      row('svelte: BezierEdge, SmoothStepEdge, StepEdge, StraightEdge: ariaLabel, deletable, hidden, selectable, zIndex', 'fields of the edge', 'WP-120'),
      row('vue: BezierEdge: curvature', '`pathOptions.curvature`', 'WP-120'),
      row('vue: SmoothStepEdge: borderRadius, offset, stepPosition', '`pathOptions`', 'WP-120'),
      row('Background: id, variant, gap, size, offset, lineWidth, color, bgColor', 'inputs of the same name', 'WP-201'),
      row('Background: patternClassName', '[patternClass]', 'WP-201'),
      row('vue: Background: x, y', '[offset]', 'WP-201'),
      row('Controls: showZoom, showFitView, showInteractive, fitViewOptions, position, orientation, ariaLabel', 'inputs of the same name', 'WP-202'),
      row('Controls: onZoomIn, onZoomOut, onFitView, onInteractiveChange', '(zoomIn), (zoomOut), (fitView), (interactiveChange)', 'WP-202'),
      row('svelte: Controls: before, after', 'projected content', 'WP-202'),
      row('svelte: Controls: buttonBgColor, buttonBgColorHover, buttonColor, buttonColorHover, buttonBorderColor', 'the `--xy-controls-button-*` properties', 'WP-202'),
      row('svelte: ControlButton: bgColor, bgColorHover, color, colorHover, borderColor', 'the `--xy-controls-button-*` properties', 'WP-202'),
      row('vue: ControlButton: disabled, label, click', 'a native button: `disabled`, `aria-label`, `(click)`', 'WP-202'),
      row('MiniMap: nodeColor, nodeStrokeColor, nodeBorderRadius, nodeStrokeWidth, nodeComponent, bgColor, maskColor, maskStrokeColor, maskStrokeWidth, position, pannable, zoomable, inversePan, zoomStep, offsetScale, width, height, ariaLabel', 'inputs of the same name', 'WP-203'),
      row('MiniMap: nodeClassName', '[nodeClass]', 'WP-203'),
      row('MiniMap: onClick, onNodeClick', '(minimapClick), (nodeClick)', 'WP-203'),
      row('vue: MiniMap: maskBorderRadius', '[maskBorderRadius]', 'WP-203', 'Not in the brief of WP-203 yet.'),
      row('vue: MiniMap: nodeDblclick, nodeMouseenter, nodeMousemove, nodeMouseleave', 'outputs of <wl-minimap>', 'WP-203'),
      row('MiniMapNode: id, x, y, width, height, color, borderRadius, strokeColor, strokeWidth, shapeRendering, selected, onClick', 'the context of `wlMiniMapNode`', 'WP-203'),
      row('svelte: MiniMapNode: nodeComponent', '[nodeComponent] of <wl-minimap>', 'WP-203'),
      row('vue: MiniMapNode: type, dragging, hidden, position, dimensions, dblclick, mouseenter, mousemove, mouseleave', 'the context of `wlMiniMapNode`', 'WP-203'),
      row('NodeResizer, NodeResizeControl: nodeId, color, minWidth, minHeight, maxWidth, maxHeight, keepAspectRatio, autoScale, shouldResize', 'inputs of the same name', 'WP-204'),
      row('NodeResizer, NodeResizeControl: onResizeStart, onResize, onResizeEnd', '(resizeStart), (resize), (resizeEnd)', 'WP-204'),
      row('NodeResizer, NodeResizeControl: isVisible, handleStyle, lineStyle, handleClassName, lineClassName', '[isVisible], [handleStyle], [lineStyle], [handleClass], [lineClass]', 'WP-204'),
      row('NodeResizeControl: position, variant', 'inputs of the same name', 'WP-204'),
      row('NodeResizer, NodeResizeControl: resizeDirection', '[resizeDirection]', 'WP-204', 'On the resizer in Svelte only; on the control everywhere.'),
      row('NodeToolbar: nodeId, isVisible, position, offset, align', 'inputs of the same name', 'WP-205'),
      row('EdgeToolbar: edgeId, x, y, isVisible, alignX, alignY', 'inputs of the same name', 'WP-206'),
      row('svelte: EdgeToolbar: selectEdgeOnClick', '[selectEdgeOnClick]', 'WP-206'),
    ],
  },
```

**2. The gates.** `package.json`, scripts:
`"check:vendored": "node tools/upstream/check.mjs"`, `"check:parity": "node tools/upstream/parity.mjs"` and
`"test:upstream": "node --test \"tools/upstream/*.test.mjs\""`; in `tools/build/verify.mjs`, in the stage of `plan: tooling tests`:
`['upstream: vendored files', 'pnpm run check:vendored']`, `['upstream: parity matrix', 'pnpm run check:parity']` and
`['upstream: tooling tests', 'pnpm run test:upstream']`. All three work offline; together they take a few seconds.

## Alternatives considered
- An allow-list of known gaps next to the check: it would be green and hide exactly what the check is for.
- Do nothing: the vendored specs can be edited unnoticed, and a component prop can be forgotten.

## Meanwhile
Everything else of WP-004 is finished. `check.mjs` and the tests are green; `parity.mjs` stays red until part 1 lands.

## Outcome

Accepted 2026-12-23, both parts as proposed. The Angular names are defaults: a brief or the glossary overrides them.

Done, checked in the review of WP-310: see `plan/manifest/features.mjs`.
