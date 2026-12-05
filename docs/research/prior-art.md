# Research: prior art

A survey of flow-editor libraries for Angular and of what xyflow users ask for, done on 2026-12-05 from npm, GitHub and the projects' own documentation. Download and star counts are a snapshot (npm week of 28 Nov to 4 Dec 2026). "Missing" features were inferred from documentation and source trees, not from hands-on testing.

## The gap

xyflow has no Angular package and has announced none: `@xyflow/angular` does not exist on npm, and the monorepo holds only react, svelte, vue and system. Angular is the most requested missing framework in their discussions (xyflow/xyflow#2012 and others) with no commitment; their own list of alternatives points Angular users to Foblex Flow, ngx-graph and ngx-vflow.

So today an Angular team chooses between:

1. a React Flow wrapper that ships React inside the Angular app,
2. a handful of very small ports on old engine versions, or
3. an Angular-native library with its own engine and its own, different API.

Nothing offers the xyflow API and behaviour, natively, on current Angular.

## Angular libraries

| Library | Latest | Angular | Licence | Stars | npm / week | Engine |
|---|---|---|---|---|---|---|
| `@foblex/flow` | 19.4.0 (2026-10) | >=17.3 | MIT | 541 | 122.6k | own |
| `@swimlane/ngx-graph` | 13.0.0 (2026-07) | 19-22 | MIT | 996 | 42.2k | own (layout-driven) |
| `ngx-vflow` | 2.7.0 (2026-09) | >=19.2 | MIT | 485 | 29.1k | own, on d3 |
| `ng-diagram` | 1.4.0 (2026-10) | >=18 | Apache-2.0 | 593 | 25.3k | own |
| `rete-angular-plugin` | 2.7.1 (2026-07) | 12-22 | MIT | 67 | 19.4k | Rete |
| `ngx-xyflow` | 0.1.1 (2026-02) | >=17 | MIT | 61 | 0.7k | wraps `@xyflow/react` |
| `@angflow/angular` | 0.3.21 (2026-08) | >=19 | MIT | 0 | 0.3k | fork of `@xyflow/system` |
| `@devdao01/ngflow` | 0.1.1 (2026-08) | >=20 | MIT | 1 | <10 | `@xyflow/system` 0.0.80 |
| `@aleksanderbodurri/ng-flow` | 0.0.1 (2026-06) | 22 | MIT | 0 | <10 | `@xyflow/system` 0.0.77 |

### What each teaches

**ngx-vflow.** The closest in spirit: node and edge arrays, template or component node types, signals. It renders an SVG root with HTML nodes inside `foreignObject`, which causes Safari CSS limitations that users report. Its own d3 integration is a maintenance burden users have asked to remove. Missing: a Controls component, keyboard navigation and ARIA, `toObject`. Open zoneless bugs despite the claim. *Lessons: do not use `foreignObject`; use the HTML node layer plus one SVG per edge like xyflow; accessibility and zoneless must be tested, not claimed.*

**ngx-xyflow.** Proves the demand for the React Flow API in Angular, and the cost of getting it by embedding React: bundle size, change-detection lag across the boundary, and no support for custom edges, Panel, the edge label renderer or the viewport portal. *Lesson: the API is wanted; the wrapper approach cannot deliver the flexibility.*

**Community ports on `@xyflow/system`.** Three exist, all on pre-1.0 engine versions, none with real adoption; one forks and republishes the engine. *Lessons: the engine can be used from Angular; pinning and an upgrade path matter, because all three were stranded by the 1.0 changes.*

**Foblex Flow.** The most used. Its model is different from xyflow's: templates and directives (`fNode`, `fConnector`, `f-connection`) with application-owned state, plus an opt-in state layer with undo/redo. Strong on features (groups, rotation, magnetic lines, virtualisation, layout packages); claims SSR safety. Users report performance problems with large flows and an unfamiliar model for people coming from React Flow. *Lessons: a directive-first API is popular with Angular developers, which supports exposing every behaviour as a composable directive in addition to the data-driven API.*

**ng-diagram.** Own engine with middlewares and transactions, component maps for node and edge templates, built-in routing and copy/paste. Roadmap still lists undo/redo and accessibility. Users report port-measurement bugs. *Lesson: measurement of handles is where these libraries break; the engine's measured, tested implementation is worth reusing.*

**ngx-graph and Rete.** Different categories: automatic layout visualisation, and a dataflow-programming framework. Not substitutes for an editor toolkit.

**Commercial.** JointJS (no Angular wrapper), GoJS (`gojs-angular`, thin wrapper over a commercial core), jsPlumb's successor. Relevant as the bar for features such as routing, grouping and export.

## What sets this project apart

| | This project | Best existing alternative |
|---|---|---|
| xyflow API and behaviour, verified by xyflow's own test suite | yes | wrapper only |
| Native Angular 22: zoneless, signals, no React | yes | partial |
| Server rendering and hydration, tested | yes | claimed by one |
| Keyboard navigation and ARIA | yes (parity with xyflow) | opt-in in one, absent in most |
| Custom nodes, edges, handles, connection line as components or templates | yes | yes |
| Composition API: inject functions and composable directives | yes | no equivalent |
| Canvas/WebGL edge rendering for very large graphs | planned (wave 6) | none |

## What xyflow users ask for

xyflow keeps the core small and sells advanced features as "Pro" examples (a paid subscription gives access to the example code). The list is a ready-made backlog for going beyond parity:

| Pro example | Where it lands here |
|---|---|
| Undo and redo | WP-401 |
| Copy and paste | WP-402 |
| Helper lines | WP-403 |
| Auto layout, force layout, dynamic layouting | WP-404 |
| Edge routing (libavoid) | WP-405 |
| Collaborative editing (Yjs) | WP-408 |
| Expand and collapse, selection grouping, dynamic grouping | WP-411 |
| Freehand draw | WP-412 |
| Editable edge | WP-415 |
| Shapes | WP-416 |
| Node position animation | WP-417 |
| Server-side image creation | WP-407 |

Most upvoted discussions and long-standing issues: visual grouping, copy/paste, editable edge paths, built-in layout, undo/redo (all above), a virtualisation RFC (WP-420 and the renderer packages), touchpad panning, a configurable zoom step, and accessibility focus order (candidates for core improvements after parity, recorded in [beyond-parity.md](../architecture/beyond-parity.md)).

These features are implemented independently from public descriptions of the behaviour. Pro example source code is not available to this project and must not be copied if someone has access to it.

## Sources

Project repositories and docs: artem-mangilev/ngx-vflow, knackstedt/ngx-xyflow, shisu89/angflow, devdao01/ngflow, AleksanderBodurri/ng-flow, Foblex/f-flow, synergycodes/ng-diagram (and ngdiagram.dev roadmap), swimlane/ngx-graph, retejs.org, docs.jointjs.com, NorthwoodsSoftware/gojs-angular, jsplumbtoolkit.com. xyflow: the system package README and changelog, pull request 5293, discussion 2012, awesome-node-based-uis, reactflow.dev/examples/pro-examples, reactflow.dev/pro, xyflow.com/blog/vue-flow-joins-xyflow. Registry and download data: registry.npmjs.org and api.npmjs.org.
