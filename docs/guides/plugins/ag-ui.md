# Agents over AG-UI

`injectAgUi()` connects a flow to an agent of your own that speaks [AG-UI](https://docs.ag-ui.com). It gives you the tools, the context and the state for the run input, and takes the events of the answer. The connection stays yours: the bridge opens none, and it needs no AG-UI package.

::sample plugins/ag-ui/copilot.ts

::example ag-ui-copilot

The flow needs [`withAgentTools()`](/guides/agents). Its options say what the agent may see and do, here as everywhere. Without it there are no tools and no state, and nothing an agent sends changes anything.

## What goes to the agent

| Signal | For | Holds |
|---|---|---|
| `tools` | `tools` | the exposed tools that can run now, each with `name`, `description` and `parameters` |
| `context` | `context` | the selection and the visible area, a sentence each, when `selection.get` and `viewport.get` are exposed |
| `state` | `state` | `{ nodes, edges }`, both by id, as `project` shows them, when `graph.getNodes` and `graph.getEdges` are exposed |

Read them when a run starts. The types fit the ones of `@ag-ui/core`; its lists are mutable, so copy ours with `[...agUi.tools()]`.

## What comes from the agent

Give every event to `handle()`, in order. Events that are not for the flow do nothing, and `handle()` never rejects. It resolves to the answers of the tool calls that were complete with this event. Add them to the messages of the next run.

Do not await one event before you read the next one. A call that needs a yes of the user takes as long as the user does.

| Event | Does |
|---|---|
| `TOOL_CALL_START`, `_ARGS`, `_END`, `_CHUNK` | runs the tool once its arguments are complete, and answers with the result or the refusal |
| `STATE_SNAPSHOT` | replaces the diagram |
| `STATE_DELTA` | applies a JSON Patch |
| `RUN_*`, `STEP_*`, `SUBAGENT_*` | update `run` |

A call for a tool this flow does not have gets no answer from it. It may belong to your backend, to another part of the page, or to another flow with its own `prefix`. Answer such a call yourself.

When the user stops the agent, call `cancel()` as well as ending your connection. Open questions end, and events that still arrive are ignored until the next `RUN_STARTED`.

## The diagram as shared state

::example ag-ui-shared-state

A snapshot or a delta is one transaction with the origin `agent`, so with [`wlHistory`](/guides/plugins-history) it is one step to undo. It is **applied as a whole or not at all**. When it is refused, `refused` says why, with the path of each problem, and the next run input has the state as it is.

The rules are the ones of the tool `graph.patch`, which has to be exposed:

- **An agent writes only the documented fields.** Nodes: `position`, `parentId`, `width`, `height`, `type`, `data`, `hidden`, `zIndex`, `ariaLabel`, `sourcePosition`, `targetPosition`. Edges: `source`, `target`, `sourceHandle`, `targetHandle`, `type`, `label`, `data`, `animated`, `hidden`, `zIndex`, `ariaLabel`. The others, such as `selected` and `measured`, can only be read.
- **What `project` hides stays as it is**, also when a snapshot replaces the diagram. An agent cannot write it, and a refusal does not tell that it exists. An object of which the agent sees only a part is changed field by field; it cannot be replaced or removed.
- **The rules for people hold.** `draggable`, `deletable`, `connectable`, `reconnectable`, `isValidConnection`, `beforeConnect`, `beforeReconnect` and `beforeDelete` have their say, and one no refuses the whole change. The grid and the extents adjust a position.
- **A change that deletes something asks `confirm`**, like a call of `graph.patch` with the same content. `remove` in its input lists everything that goes, the children and edges included. When the diagram has changed before the answer comes and something else would go, the change is refused. Without a `confirm` function it goes ahead.

A snapshot needs both `nodes` and `edges`, so that an empty object cannot wipe the diagram by accident. The viewport is not in the state; the agent moves it with a tool.

If the diagram is one part of a larger state, pass on that part only:

::sample plugins/ag-ui/shared-part.ts

## Show what the agent does

::example ag-ui-workflow

`run` has the state of the run as signals: `status`, `steps`, `agents` for its sub-agents, `interrupts` and `error`. Everybody who calls `injectAgUi()` in a flow gets the same run, so a node can show its step. `run.nodes()` takes the node ids by the name of the step, or a function.

::sample plugins/ag-ui/step-node.ts

When a node has several steps, the most urgent one counts: `failed`, then `running`, `interrupted`, `cancelled` and `finished`. Steps with the same name are one step, which runs as long as one of them does.

**An interrupt** is a question. `run.interrupts()` has it with the text of the agent. Start the next run with `resume` in its input, and the steps go on where they were. A run that starts with an `input` without `resume` begins anew.

**Say a change once.** A stream has many events, and a live region that follows them all is noise. Bind one short sentence to `run.status`: a computed text changes only when the state does.

::sample plugins/ag-ui/run-status.ts

## Safety

Everything an agent sends is untrusted. Arguments, snapshots and patches are checked and limited in size before anything happens. Texts of the agent, such as `run.error().message` and the name of a step, are only texts: bind them with `{{ }}`, never as HTML.

What your diagram contains goes to the agent. Its labels may hold instructions somebody wrote for it, so ask for a confirmation where a mistake costs something, and use `project` for what must not leave the page.

## On the server

Nothing runs on the server. The signals have their first values, and a node shows itself as if no agent had started.
