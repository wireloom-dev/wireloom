# Agents

Let an AI agent read and edit a diagram through tools. A tool is a command that describes itself.

**Without a `confirm` function, deletions go ahead.** Development mode says so once, and undo is then the only safety net. Give `withAgentTools()` a `confirm` function before you expose `graph.remove`.

## Turn it on

`withAgentTools()` makes the catalogue. `withWebMcp()` registers it with the browser, where the browser has WebMCP; on the server and in other browsers it does nothing. WebMCP is a draft standard.

| Option | Meaning |
|---|---|
| `expose` | which commands an agent may call. Without it: every command that describes itself |
| `project` | what of a node or edge an agent may see. Without it: the public fields and `data` |
| `confirm` | asked before a consequential command runs; may return a promise |
| `types` | what your node and edge types are for, and what their `data` holds |
| `access` | `'full'` lets an agent change [everything you can](/guides/agents#full-access). Without it: what is harmless |
| `functions` | your own functions, which an agent chooses by name |
| `prefix` | put before every tool name, to tell two flows apart |

::sample agent-editor.ts

## What an agent can do

- Built-in tools read and edit the graph, the selection and the viewport: `graph.describe`, `graph.getTypes`, `graph.addNodes`, `graph.addEdges`, `graph.updateNodes`, `graph.moveNodes`, `graph.remove`, `viewport.fitView` and others. The tool name has `_` in place of `.`.
- Its input is checked against the schema before the command sees it. Treat it as untrusted all the same.
- An edit keeps to `draggable`, `deletable`, `connectable`, the extents and the guards, and is one transaction with the origin `agent`.
- A controlled flow emits the changes and applies nothing.

## Let an agent decide how it looks

An agent sets the looks of a node or an edge with the same tools that add and change them:

| Of | It may set |
|---|---|
| a node | `type`, `data`, `style`, `width`, `height`, `sourcePosition`, `targetPosition`, `zIndex`, `hidden` |
| an edge | `type`, `label`, `data`, `style`, `labelStyle`, `labelShowBg`, `labelBgStyle`, `labelBgPadding`, `labelBgBorderRadius`, `pathOptions`, `markerStart`, `markerEnd`, `animated`, `zIndex`, `hidden` |

::example agent-looks

A `style` holds colours, gradients, borders, shadows, fonts, opacity and padding, and the `stroke` and `fill` of an edge. It also takes the CSS variables of the library, which begin with `--xy-` or `--wl-`. An edit changes only the properties it names, and `null` takes one away.

Icons, badges and other content belong to a node type of your own. Say in `types` what its `data` holds:

::sample agent-types.ts

`graph.getTypes` gives an agent the built-in types and yours, with what you say about them. A type that nothing draws is refused, and so is `data` that does not match your schema. The refusal says what is wrong, so the agent can correct it.

An agent cannot set everything CSS can do, because what it writes may come from somebody else's text:

- **No addresses.** `url()` is refused: a picture from another server can carry away what the agent has read.
- **No place on the page.** `position`, `transform`, `display` and `pointer-events` are refused: a node could cover a button of your application.
- **No class names and no HTML attributes.** Use a node type.

With [full access](/guides/agents#full-access) an agent may do all of this. Your own code always may, and an edit of an agent leaves them as they are. To keep looks to yourself altogether, leave the tools that edit out of `expose`.

## Let an agent set up the canvas

With `withAgentSettings()` an agent wires the flow itself, the way you do in a template. Add it next to `withAgentTools()`:

::sample agent-canvas.ts

It brings two tools, `flow.getSettings` and `flow.setSettings`:

| Setting | What an agent can do |
|---|---|
| `backgrounds` | set the colour, the pattern, its colour, distance and size, and put several on top of each other |
| `minimap`, `controls` | set the inputs of `<wl-minimap>` and `<wl-controls>` that hold plain values |
| `options` | set the inputs of `<wire-loom>`: light or dark, the grid, zoom limits, how the wheel and dragging behave, the look of every edge and of the line while connecting, selecting, connecting and keys |
| `reset` | go back to what your template says, by name or for `all` |

::example agent-canvas

- In dark mode a background has a colour of its own. Give the upper ones `bgColor: 'transparent'`, or they hide those below.
- A part your template does not have is added. One it has is changed in its place, or hidden with `hidden`.
- What an agent sets wins over your inputs until it is reset. A change is done whole or not at all.
- Undo does not cover it, because it is not part of the diagram. `injectAgentSettings()` gives you `settings()` to save and `change()` to restore or reset it.
- What lets the user do more than before, such as `nodesDraggable: true` or a new `deleteKeyCode`, goes through `confirm` first.

Colours follow the rules above, so no addresses. Class names, the options for keyboards and screen readers and the renderer of the edges need [full access](/guides/agents#full-access). To allow reading only, leave `flow.setSettings` out of `expose`.

## Full access

`access: 'full'` gives an agent what a developer has. It is off by default:

::sample agent-full-access.ts

| Of | It may set besides |
|---|---|
| a node | any CSS with addresses, `class`, `ariaRole`, `domAttributes`, `draggable`, `selectable`, `connectable`, `deletable`, `focusable`, `dragHandle`, `extent`, `expandParent`, `origin`, `handles` |
| an edge | any CSS with addresses, `class`, `ariaRole`, `domAttributes`, `selectable`, `deletable`, `focusable`, `reconnectable`, `interactionWidth`, a marker of yours by its id |
| the canvas | class names, addresses in colours, `nodeOrigin`, `keyScope`, `nodesFocusable`, `edgesFocusable`, `disableKeyboardA11y`, `autoPanOnNodeFocus`, `ariaLabelConfig` |
| the edges | `edgeRenderer`: `svg`, `canvas` or `webgl`, while the flow runs |

::example agent-full-access

**Use it only when you trust everything the agent reads.** A page or a file by somebody else can tell an agent what to do. With full access it can then make the browser load an address that carries what is in the diagram, or put a node over a button. A [content security policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP) with `img-src` limits the addresses.

- **An agent sends no code,** unless you [let it](/guides/agents#let-an-agent-write-code). `onclick` and other handlers, `javascript:` addresses and HTML are refused. For a rule such as `isValidConnection`, or a colour for each node of the minimap, you write the functions and give them names in `functions`. The agent chooses a name. This works without full access too.
- **Your limits still count.** `expose` and your guards stay, and `confirm` is asked before a user may do more than now, or a function takes the place of one of yours. An agent cannot switch a guard off, only choose another one you have named.
- **The renderer needs its package.** `svg` is always there. Add [`provideCanvasEdgeLayer()`](/guides/plugins-renderer-canvas) for `canvas`, or [`provideWebglEdgeLayer()`](/guides/plugins-renderer-webgl) for all three.
- **What only makes sense at the start stays yours:** `id`, `controlled`, `width`, `height`, `defaultViewport`, `fitView` and `debug`. An agent moves the view with the `viewport` tools.

[AG-UI](/guides/plugins-ag-ui) follows `access`. [A2UI](/guides/plugins-a2ui) has an `access` of its own, in `flowCatalog()`.

## Let an agent write code

`withAgentCode()` lets an agent write JavaScript and run it in the page. It is off by default, also with full access, and comes from an entry point of its own:

::sample agent-code.ts

It adds two things:

- **The tool `flow.runCode`** runs code with `flow`, which is what `injectFlow()` returns, and `runtime`, which has the services of the flow. What the code returns goes back to the agent, and so does an error. What it changes at once is one step for undo.
- **Functions in `flow.setSettings`.** Where a setting is a function, such as `isValidConnection`, `beforeDelete` or the `nodeColor` of the minimap, an agent sends `{ code: '({ target }) => target === "pack"' }`.

::example agent-code

**The code can do everything your page can, as the person who uses it:** read what is on the page, call your server, and send data away. If somebody else's text tells the agent what to write, that is who runs code in your application. So before you turn it on:

- **Give `withAgentTools()` a `confirm` function.** It is asked before every run and gets the code in `input`. Without one, code runs at once.
- **Restore saved settings only from people you trust.** They hold the functions an agent has written, and restoring them runs those.
- **Run it somewhere safer if you can.** `withAgentCode({ compile })` takes a function that makes a function of the code. Use it to run code in an interpreter, or to refuse what you do not like.
- **Check your content security policy.** Code needs `script-src 'unsafe-eval'`. Without it, the agent gets the browser's error and nothing runs.

It never runs on the server. Settings with code are refused there, so restore them in the browser. [A2UI](/guides/plugins-a2ui) takes no code.

## Try it without an agent

`injectFlowTools()` lists the tools and calls one. A call never throws; it answers with a result, or with an error code such as `invalid-input` or `rejected`. In tests, `provideWebMcpTesting()` from `@wireloom/primitives/webmcp/testing` stands in for the browser.
