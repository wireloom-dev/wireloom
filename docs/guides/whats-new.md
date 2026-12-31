# What is new

The versions of Wireloom, newest first, with what they bring. Each package has the full list in its `CHANGELOG.md`, and [Versions and deprecations](/guides/versioning) says what a number promises.

## 1.1

Nothing in your application has to change.

**An AI agent gets the control you want it to have.** Until now an agent could edit a diagram. Now it can also decide how it looks, and more if you say so:

- **Looks.** Colours, borders, fonts, labels and arrow heads, with the tools it already had. `graph.getTypes` tells it which node and edge types there are. [Let an agent decide how it looks](/guides/agents#let-an-agent-decide-how-it-looks).
- **The canvas.** `withAgentSettings()` lets it set the background, light or dark, the minimap, the controls and the options of `<wire-loom>`. [Let an agent set up the canvas](/guides/agents#let-an-agent-set-up-the-canvas).
- **Full access.** `access: 'full'` gives it what a developer has, except code. Off by default. [Full access](/guides/agents#full-access).
- **JavaScript.** `withAgentCode()` lets it write code and run it in the page. Off by default, also with full access. [Let an agent write code](/guides/agents#let-an-agent-write-code).

::example agent-canvas

**An agent that names a type nothing draws is refused.** It used to get the default node. The refusal says what is wrong, so the agent can correct it.

**The edges change between SVG, canvas and WebGL while the flow runs.** `injectEdgeRenderer()` switches, for example when a graph grows. [Edges on a canvas](/guides/plugins-renderer-canvas).

**The context menu works inside a shadow root.** Its keys are heard there, and the focus goes back to where it was. [In a shadow root](/guides/theming#in-a-shadow-root) shows how to set one up.

**The documentation has a site for each version.** Choose one beside the name at the top.

## 1.0

The first release: the capabilities of React Flow for Angular, with signals, without zone.js, and with server rendering. Start with [Getting started](/guides/getting-started), or [come from React Flow](/guides/from-react-flow).
