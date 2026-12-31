# @wireloom/renderers

## 1.1.0

### Minor Changes

- 42d393e: AI agents can decide how a diagram looks: colours, borders, fonts, the style of an edge and its label, and arrow heads, with the agent tools, AG-UI and A2UI. The new tool `graph.getTypes` tells an agent which node and edge types there are, and the option `types` of `withAgentTools()` says what their `data` holds, such as an icon. An agent that names a type nothing draws is now refused; it used to get the default node. Styles cannot load addresses or move an element over the page.
  
  With `withAgentSettings()` from the new entry point `@wireloom/core/agent-settings` an agent also sets up the canvas: backgrounds, light or dark, the minimap, the controls, and the options of `<wire-loom>`. It adds the parts your template does not have. `injectAgentSettings()` lets you save, restore and reset what was set.
  
  `withAgentTools({ access: 'full' })` lets an agent change everything a developer can: any CSS with addresses, class names, HTML attributes, what a person may do with an element, the options for keyboards and screen readers, and what draws the edges. It is off by default, and it does not let an agent send code: with `functions` you name functions of your own, such as rules for connections, and the agent chooses one. AG-UI follows the option; A2UI has it in `flowCatalog()`.
  
  The edges of a flow can change between SVG, canvas and WebGL while it runs: `injectEdgeRenderer()` from `@wireloom/renderers/canvas`, and the option `renderer` for the start.
  
  `withAgentCode()` from the new entry point `@wireloom/primitives/agent-code` lets an agent write JavaScript: with the tool `flow.runCode`, and in `flow.setSettings` where a setting is a function. It is off by default, also with full access. The code can do everything your page can, so read the guide first; `confirm` is asked before each run and gets the code.

### Patch Changes

- Updated dependencies [42d393e]
  - @wireloom/kernel@1.1.0
  - @wireloom/primitives@1.1.0
  - @wireloom/core@1.1.0

## 1.0.0

### Minor Changes

- 8ed45e8: Edges on a canvas follow a change at the cost of what has changed. A dragged node writes only its own edges, a selected edge keeps its line, and a page without server content does not make the SVG of edges the canvas draws. An edge layer of your own is provided with `provideEdgeLayer(() => new MyLayer())`. An application without such a layer does not ship the code that works for one.
- 18ac87d: Edges on a canvas. `provideCanvasEdgeLayer()` from `@wireloom/renderers/canvas` draws the edges of a flow on a 2D canvas instead of in SVG, without a change to a template. Edges with a component, a template or a class stay in SVG beside them. Clicks, reconnecting, the keyboard and screen readers work as before, the server still sends SVG, and with `levelOfDetail` small nodes become rectangles.
- 2abec7d: Edges on the graphics card. `provideWebglEdgeLayer()` from `@wireloom/renderers/webgl` draws the lines and markers of the built-in edge types with WebGL2, for graphs with tens of thousands of edges. It has the options, the pointer, the keyboard, the labels and the small nodes of `provideCanvasEdgeLayer()`. Without WebGL2, and while the browser has taken the graphics card away, the canvas draws the edges.
  
  On the canvas, an edge whose `interactionWidth` grows while the edge stays where it is now reacts in the whole new width.
- 94b780a: `levelOfDetail` takes the elements of small nodes out of the page instead of hiding them, and draws a rectangle with the label of the node, on the canvas and with WebGL. Panning over thousands of nodes and the memory they need get several times better. Above the zoom the elements come back in slices, the ones in view first. While a node is a picture, a screen reader, the `Tab` key and the search of the browser do not find it. `levelOfDetail.label` gives the text. And a drag of one node in a large graph no longer costs more with the number of its edges.

### Patch Changes

- 0ceb0ff: A click with the selection key on an edge of the canvas is always a click on that edge, as on an edge in SVG. Before, it was one on the pane when the pointer arrived and pressed within a frame. The `click` of a `GestureClaim` may return `true` for it: the browser's click is then reported for no part.
- 967242a: An export of the whole diagram has the nodes that `levelOfDetail` shows as pictures. Their elements come back for as long as the export takes.
- 94b780a: The edges on the canvas take their names and what they are called from the message table, as the ones in SVG do. An application that translates its texts gets no English there any more.
- Updated dependencies [f496952]
- Updated dependencies [8ed45e8]
- Updated dependencies [6601f68]
- Updated dependencies [a7a0d9c]
- Updated dependencies [ca12d75]
- Updated dependencies [63a0ded]
- Updated dependencies [07be74b]
- Updated dependencies [5c5e2bc]
- Updated dependencies [6601f68]
- Updated dependencies [e9a7f60]
- Updated dependencies [4bf3431]
- Updated dependencies [37d5440]
- Updated dependencies [a787fdd]
- Updated dependencies [05bc9d3]
- Updated dependencies [5e8c5da]
- Updated dependencies [7dbecc7]
- Updated dependencies [636a281]
- Updated dependencies [8d1c9f2]
- Updated dependencies [7772950]
- Updated dependencies [a3bae66]
- Updated dependencies [ee5f57f]
- Updated dependencies [6cb5d2e]
- Updated dependencies [c19d185]
- Updated dependencies [f1c3556]
- Updated dependencies [48ea6f4]
- Updated dependencies [78a0f6a]
- Updated dependencies [e77f767]
- Updated dependencies [b63f7e9]
- Updated dependencies [831a11b]
- Updated dependencies [8af591d]
- Updated dependencies [f12d5fe]
- Updated dependencies [3fb4f8d]
- Updated dependencies [efe1c46]
- Updated dependencies [fd7b258]
- Updated dependencies [47c297f]
- Updated dependencies [7171ce0]
- Updated dependencies [1f50d74]
- Updated dependencies [8ae653f]
- Updated dependencies [0ab899a]
- Updated dependencies [7fb8880]
- Updated dependencies [218579a]
- Updated dependencies [f8ad707]
- Updated dependencies [24cdf62]
- Updated dependencies [a61d16b]
- Updated dependencies [2b879ad]
- Updated dependencies [dee176e]
- Updated dependencies [db6160a]
- Updated dependencies [059f44d]
- Updated dependencies [fe4eeae]
- Updated dependencies [f785b1d]
- Updated dependencies [5b90191]
- Updated dependencies [5de5013]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [0ceb0ff]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [2a47dc5]
- Updated dependencies [94b780a]
- Updated dependencies [f8ad707]
- Updated dependencies [0f94e2e]
- Updated dependencies [8cafd44]
- Updated dependencies [2abec7d]
- Updated dependencies [3a276d9]
- Updated dependencies [1985742]
- Updated dependencies [1985742]
- Updated dependencies [c0e8f86]
- Updated dependencies [967242a]
- Updated dependencies [94b780a]
  - @wireloom/primitives@1.0.0
  - @wireloom/core@1.0.0
  - @wireloom/kernel@1.0.0

## 1.0.0-rc.1

### Patch Changes

- Updated dependencies [8cafd44]
  - @wireloom/primitives@1.0.0-rc.1
  - @wireloom/core@1.0.0-rc.1
  - @wireloom/kernel@1.0.0-rc.1

## 1.0.0-rc.0

### Minor Changes

- 8ed45e8: Edges on a canvas follow a change at the cost of what has changed. A dragged node writes only its own edges, a selected edge keeps its line, and a page without server content does not make the SVG of edges the canvas draws. An edge layer of your own is provided with `provideEdgeLayer(() => new MyLayer())`. An application without such a layer does not ship the code that works for one.
- 18ac87d: Edges on a canvas. `provideCanvasEdgeLayer()` from `@wireloom/renderers/canvas` draws the edges of a flow on a 2D canvas instead of in SVG, without a change to a template. Edges with a component, a template or a class stay in SVG beside them. Clicks, reconnecting, the keyboard and screen readers work as before, the server still sends SVG, and with `levelOfDetail` small nodes become rectangles.
- 2abec7d: Edges on the graphics card. `provideWebglEdgeLayer()` from `@wireloom/renderers/webgl` draws the lines and markers of the built-in edge types with WebGL2, for graphs with tens of thousands of edges. It has the options, the pointer, the keyboard, the labels and the small nodes of `provideCanvasEdgeLayer()`. Without WebGL2, and while the browser has taken the graphics card away, the canvas draws the edges.
  
  On the canvas, an edge whose `interactionWidth` grows while the edge stays where it is now reacts in the whole new width.
- 94b780a: `levelOfDetail` takes the elements of small nodes out of the page instead of hiding them, and draws a rectangle with the label of the node, on the canvas and with WebGL. Panning over thousands of nodes and the memory they need get several times better. Above the zoom the elements come back in slices, the ones in view first. While a node is a picture, a screen reader, the `Tab` key and the search of the browser do not find it. `levelOfDetail.label` gives the text. And a drag of one node in a large graph no longer costs more with the number of its edges.

### Patch Changes

- 0ceb0ff: A click with the selection key on an edge of the canvas is always a click on that edge, as on an edge in SVG. Before, it was one on the pane when the pointer arrived and pressed within a frame. The `click` of a `GestureClaim` may return `true` for it: the browser's click is then reported for no part.
- 967242a: An export of the whole diagram has the nodes that `levelOfDetail` shows as pictures. Their elements come back for as long as the export takes.
- 94b780a: The edges on the canvas take their names and what they are called from the message table, as the ones in SVG do. An application that translates its texts gets no English there any more.
- Updated dependencies [f496952]
- Updated dependencies [8ed45e8]
- Updated dependencies [6601f68]
- Updated dependencies [a7a0d9c]
- Updated dependencies [ca12d75]
- Updated dependencies [63a0ded]
- Updated dependencies [07be74b]
- Updated dependencies [5c5e2bc]
- Updated dependencies [6601f68]
- Updated dependencies [e9a7f60]
- Updated dependencies [4bf3431]
- Updated dependencies [37d5440]
- Updated dependencies [a787fdd]
- Updated dependencies [05bc9d3]
- Updated dependencies [5e8c5da]
- Updated dependencies [7dbecc7]
- Updated dependencies [636a281]
- Updated dependencies [8d1c9f2]
- Updated dependencies [7772950]
- Updated dependencies [a3bae66]
- Updated dependencies [ee5f57f]
- Updated dependencies [6cb5d2e]
- Updated dependencies [c19d185]
- Updated dependencies [f1c3556]
- Updated dependencies [48ea6f4]
- Updated dependencies [78a0f6a]
- Updated dependencies [e77f767]
- Updated dependencies [b63f7e9]
- Updated dependencies [831a11b]
- Updated dependencies [8af591d]
- Updated dependencies [f12d5fe]
- Updated dependencies [3fb4f8d]
- Updated dependencies [efe1c46]
- Updated dependencies [fd7b258]
- Updated dependencies [47c297f]
- Updated dependencies [7171ce0]
- Updated dependencies [1f50d74]
- Updated dependencies [8ae653f]
- Updated dependencies [0ab899a]
- Updated dependencies [7fb8880]
- Updated dependencies [218579a]
- Updated dependencies [b2fc41d]
- Updated dependencies [24cdf62]
- Updated dependencies [a61d16b]
- Updated dependencies [2b879ad]
- Updated dependencies [dee176e]
- Updated dependencies [db6160a]
- Updated dependencies [059f44d]
- Updated dependencies [fe4eeae]
- Updated dependencies [f785b1d]
- Updated dependencies [5b90191]
- Updated dependencies [5de5013]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [0ceb0ff]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [2a47dc5]
- Updated dependencies [94b780a]
- Updated dependencies [8cf9d4b]
- Updated dependencies [0f94e2e]
- Updated dependencies [2abec7d]
- Updated dependencies [3a276d9]
- Updated dependencies [1985742]
- Updated dependencies [1985742]
- Updated dependencies [c0e8f86]
- Updated dependencies [967242a]
- Updated dependencies [94b780a]
  - @wireloom/primitives@1.0.0-rc.0
  - @wireloom/core@1.0.0-rc.0
  - @wireloom/kernel@1.0.0-rc.0
