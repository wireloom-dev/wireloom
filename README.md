<p align="center">
  <a href="https://wireloom-dev.github.io/wireloom/">
    <img src="docs/assets/banner.png" alt="Wireloom: node-based editors for Angular. A flow of colour, wave and swirl nodes, connected by edges." width="100%">
  </a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@wireloom/core"><img src="https://img.shields.io/npm/v/%40wireloom%2Fcore?color=ff6b4f" alt="npm version"></a>
  <a href="https://github.com/wireloom-dev/wireloom/actions/workflows/ci.yml"><img src="https://github.com/wireloom-dev/wireloom/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <img src="https://img.shields.io/badge/Angular-22.2%2B-a58bff" alt="Angular 22.2 or later">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-35cfc9" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://wireloom-dev.github.io/wireloom/guides/getting-started"><b>Get started</b></a> ·
  <a href="https://wireloom-dev.github.io/wireloom/examples">Examples</a> ·
  <a href="https://wireloom-dev.github.io/wireloom/reference/core">API reference</a> ·
  <a href="https://wireloom-dev.github.io/wireloom/guides/from-react-flow">Coming from React Flow</a> ·
  <a href="https://wireloom-dev.github.io/wireloom/guides/whats-new">What's new</a>
</p>

Wireloom is a library for building node-based editors and interactive diagrams in Angular: workflow builders, pipeline
editors, visual programming, diagrams people can edit. It has the capabilities of
[React Flow and Svelte Flow](https://github.com/xyflow/xyflow), on an engine of its own that is written for Angular.

## Why Wireloom

- **Made for modern Angular.** Angular 22.2+, zoneless, standalone, signals everywhere.
- **Signals are the model.** Every node and edge is a signal. Moving one node re-renders that node and its edges, nothing else.
- **Server rendering and hydration.** The server sends nodes, edge paths and the fitted viewport.
- **Two ways to write a flow.** Give it arrays, as in React Flow, or put directives on your own elements.
- **Replaceable at every seam.** Gestures, commands, key bindings, guards, change interceptors, edge paths and the spatial index come through dependency injection.
- **More than parity.** Undo and redo, clipboard, helper lines, auto layout, edge routing, collaboration, devtools, and Canvas, WebGL and WebAssembly for large graphs.
- **Usable by AI agents.** Every command describes itself, so it is also a tool, with validated input and one undoable step. [You decide how far an agent may go](#let-an-ai-agent-use-it).

## Install

In an Angular 22.2 (or later 22) application:

```sh
ng add @wireloom/core
```

`ng add` installs the kit and adds the stylesheet. With another package manager, install `@wireloom/core` and add
this to your global styles:

```css
@import '@wireloom/core/styles/style.css';
```

## Your first flow

```ts
import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';

@Component({
  selector: 'app-editor',
  imports: [Background, Controls, Wireloom],
  template: `
    <div style="height: 100vh">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView>
        <wl-background variant="dots" />
        <wl-controls />
      </wire-loom>
    </div>
  `,
})
export class Editor {
  protected readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Hello' } },
    { id: 'b', position: { x: 220, y: 80 }, data: { label: 'World' } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'a-b', source: 'a', target: 'b' }]);
}
```

With `[(nodes)]` and `[(edges)]` the flow writes every change back to your signals, and a new connection becomes an edge
without a handler. `<wire-loom>` fills its parent, so give the parent a height.

When the diagram should be your own markup, use the
[headless directives](https://wireloom-dev.github.io/wireloom/guides/authoring-modes): `wlNode`, `wlHandle` and `wlEdge`
on your own elements, with your own CSS.

## Let an AI agent use it

An agent can read and edit the diagram, decide how it looks and set up the canvas. Each level is a line of its own, and
only what you add is there:

| Add | What an agent can do |
|---|---|
| `withAgentTools()` | read and edit nodes and edges, with harmless looks: colours, borders, fonts, labels, arrow heads |
| `withAgentSettings()` | set the background, light or dark, the minimap, the controls and the options of the flow |
| `withAgentTools({ access: 'full' })` | set everything else a developer can, except code |
| `withAgentCode()` | write JavaScript and run it in the page |

```ts
import { provideWireloom } from '@wireloom/core';
import { withAgentSettings } from '@wireloom/core/agent-settings';
import { withAgentTools } from '@wireloom/primitives/agent-tools';

provideWireloom(
  withAgentTools({ confirm: ({ title, name }) => window.confirm(`Let the agent do this: ${title ?? name}?`) }),
  withAgentSettings(),
);
```

`confirm` is asked before anything a user would want to know about, such as a deletion. Read the
[guide for agents](https://wireloom-dev.github.io/wireloom/guides/agents) before you turn on the last two: it says what
can go wrong.

## Built with it

<p align="center">
  <a href="https://wireloom-dev.github.io/wireloom/examples/agent-studio">
    <img src="docs/assets/agent-studio.png" alt="An AI workflow built with Wireloom: a customer message is sorted, an order and a policy are looked up, an answer is written and a person approves it." width="100%">
  </a>
</p>

Custom nodes with forms, inside an ordinary flow. [Run it and read its source](https://wireloom-dev.github.io/wireloom/examples/agent-studio),
or look through [all the examples](https://wireloom-dev.github.io/wireloom/examples).

## Documentation of each version

The [site](https://wireloom-dev.github.io/wireloom/) is about the newest version. Each older one keeps its own, with its
guides, reference and running examples, such as [1.0](https://wireloom-dev.github.io/wireloom/v1.0/). The picker beside
the name takes you from one to the other.

## Packages

All packages carry the same version and are released together. Start with `@wireloom/core`; it brings the two below it.

| Package | What it is |
|---|---|
| [`@wireloom/core`](https://www.npmjs.com/package/@wireloom/core) | `<wire-loom>`, background, controls, minimap, resizer and toolbars: the kit that matches React Flow |
| [`@wireloom/primitives`](https://www.npmjs.com/package/@wireloom/primitives) | The runtime, the headless directives, agent tools and [WebMCP](https://wireloom-dev.github.io/wireloom/guides/agents) |
| [`@wireloom/kernel`](https://www.npmjs.com/package/@wireloom/kernel) | The engine in plain TypeScript: no Angular, no DOM, no dependency |
| [`@wireloom/plugins`](https://www.npmjs.com/package/@wireloom/plugins) | History, clipboard, helper lines, drag and drop, grouping, lasso, export and more, one entry point each |
| [`@wireloom/layout`](https://www.npmjs.com/package/@wireloom/layout) | Automatic layout with Dagre, ELK, d3-hierarchy or d3-force |
| [`@wireloom/routing`](https://www.npmjs.com/package/@wireloom/routing) | Edges that go around nodes, also in a worker |
| [`@wireloom/renderers`](https://www.npmjs.com/package/@wireloom/renderers) | Canvas and WebGL layers for many edges |
| [`@wireloom/compute`](https://www.npmjs.com/package/@wireloom/compute) | WebAssembly kernels for heavy arithmetic |
| [`@wireloom/collab`](https://www.npmjs.com/package/@wireloom/collab) | Real-time collaboration with Yjs |
| [`@wireloom/devtools`](https://www.npmjs.com/package/@wireloom/devtools) | An inspector, the transaction log and update counters |
| [`@wireloom/elements`](https://www.npmjs.com/package/@wireloom/elements) | The editor as a custom element, for pages that are not Angular applications |

## Coming from another library

The data model is React Flow's: `Node`, `Edge`, `Connection` and `Viewport` keep their field names, so a saved document
loads unchanged.

- [From React Flow](https://wireloom-dev.github.io/wireloom/guides/from-react-flow), including every difference in behaviour
- [From ngx-vflow](https://wireloom-dev.github.io/wireloom/guides/from-ngx-vflow)
- [From Foblex Flow](https://wireloom-dev.github.io/wireloom/guides/from-foblex-flow)

## How it is checked

React Flow is the reference for behaviour, at one pinned version. Three referees decide whether Wireloom matches it:

1. The upstream Playwright suite, run against this library.
2. Differential tests of the kernel against the pinned upstream functions.
3. A conformance suite that sends the same input to a live React Flow page and to Wireloom.

Where the two differ on purpose, a decision record says why: see [ADR-0033](docs/adr/0033-deviations-from-upstream.md).

## Working on Wireloom

```sh
pnpm install --frozen-lockfile   # Node from .node-version, pnpm 12
pnpm exec playwright install     # once, for browser and end-to-end tests
pnpm verify                      # every gate, the same as CI
```

The work is planned as work packages that people and AI agents take in parallel. The plan tooling needs only Node and git.

```sh
node tools/plan/board.mjs                                   # live status of every work package
node tools/plan/board.mjs --ready                           # what can be claimed right now
node tools/plan/claim.mjs WP-xxx --as <name> --worktree     # claim one and get a private worktree
```

| Where to look | |
|---|---|
| [docs/architecture/overview.md](docs/architecture/overview.md) | The three layers, state, input, the write path, rendering, server rendering |
| [docs/architecture/public-api.md](docs/architecture/public-api.md) | What using the library looks like, and where it differs from xyflow |
| [docs/architecture/glossary.md](docs/architecture/glossary.md) | Every name used by the design |
| [docs/architecture/beyond-parity.md](docs/architecture/beyond-parity.md) | Extensions, including Canvas, WebGL and WASM |
| [docs/adr/](docs/adr) | Architecture decisions; start with ADR-0011 to ADR-0017 |
| [docs/research/](docs/research) | What was investigated: the xyflow engine, Angular 22, prior art, agent interfaces |
| [docs/standards/](docs/standards) | Code quality and testing standards |
| [plan/README.md](plan/README.md) | How the plan is organised and the commands to work with it |
| [plan/STORIES.md](plan/STORIES.md) | What users, application developers and extension authors get, by epic |
| [plan/BOARD.md](plan/BOARD.md) | Waves, milestones, the critical path and the dependency graph |
| [plan/PROTOCOL.md](plan/PROTOCOL.md) | How agents claim work and why they cannot collide |
| [plan/PARITY.md](plan/PARITY.md) | Every xyflow feature mapped to its Angular API and work package |
| [plan/OPEN-DECISIONS.md](plan/OPEN-DECISIONS.md) | Decisions made by and waiting for the repository owner |
| [RELEASING.md](RELEASING.md) | How a release is made |
| [AGENTS.md](AGENTS.md) | Instructions every agent reads first |

## Relationship to xyflow

This is an independent project. It is not affiliated with or endorsed by xyflow (webkid GmbH) or by the Angular team,
and it has nothing to do with Stardock's Wireloom, a tool for wireframes. It does not depend on any xyflow package. It
ports behaviour, data shapes, algorithms and styles from `@xyflow/system`, `@xyflow/react`, `@xyflow/svelte` and
`@xyflow/vue`, all MIT licensed, Copyright (c) 2019-2025 webkid GmbH, and it uses their published packages and test
suite during development to prove that it behaves the same.

## License

[MIT](LICENSE). Notices for ported code are in [NOTICE](NOTICE).
