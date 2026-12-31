---
'@wireloom/kernel': minor
'@wireloom/primitives': minor
'@wireloom/core': minor
'@wireloom/plugins': minor
'@wireloom/renderers': minor
---

AI agents can decide how a diagram looks: colours, borders, fonts, the style of an edge and its label, and arrow heads, with the agent tools, AG-UI and A2UI. The new tool `graph.getTypes` tells an agent which node and edge types there are, and the option `types` of `withAgentTools()` says what their `data` holds, such as an icon. An agent that names a type nothing draws is now refused; it used to get the default node. Styles cannot load addresses or move an element over the page.

With `withAgentSettings()` from the new entry point `@wireloom/core/agent-settings` an agent also sets up the canvas: backgrounds, light or dark, the minimap, the controls, and the options of `<wire-loom>`. It adds the parts your template does not have. `injectAgentSettings()` lets you save, restore and reset what was set.

`withAgentTools({ access: 'full' })` lets an agent change everything a developer can: any CSS with addresses, class names, HTML attributes, what a person may do with an element, the options for keyboards and screen readers, and what draws the edges. It is off by default, and it does not let an agent send code: with `functions` you name functions of your own, such as rules for connections, and the agent chooses one. AG-UI follows the option; A2UI has it in `flowCatalog()`.

The edges of a flow can change between SVG, canvas and WebGL while it runs: `injectEdgeRenderer()` from `@wireloom/renderers/canvas`, and the option `renderer` for the start.

`withAgentCode()` from the new entry point `@wireloom/primitives/agent-code` lets an agent write JavaScript: with the tool `flow.runCode`, and in `flow.setSettings` where a setting is a function. It is off by default, also with full access. The code can do everything your page can, so read the guide first; `confirm` is asked before each run and gets the code.
