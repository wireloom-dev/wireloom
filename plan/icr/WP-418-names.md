# WP-418: names of the AG-UI bridge

Status: done
Requested by: agent-418 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The glossary does not have the names `@wireloom/plugins/ag-ui` exports.

## Smallest change that would work

`docs/architecture/glossary.md`, section "Plugins":

| Name | Meaning |
|---|---|
| `injectAgUi()`, `AgUi` | The flow for an agent that speaks AG-UI: `tools`, `context`, `state`, `refused`, `run`, `handle(event)`, `cancel()`. |
| `AgUiEvent`, `AgUiTool`, `AgUiContext`, `AgUiToolMessage` | The parts of the protocol the bridge reads and writes, as structural types of our own. |
| `AgUiState` | The diagram as shared state: `nodes` and `edges` by id, as the projection shows them. |
| `AgUiRun`, `AgUiRunStatus`, `AgUiRunError`, `AgUiInterrupt` | The run of the agent as signals: `status`, `steps`, `agents`, `interrupts`, `error`, `nodes(nodeOf)`. |
| `AgUiStep`, `AgUiStepStatus`, `AgUiStepNodes`, `AgUiAgent` | A step and where it is, which node a step is about, and a sub-agent. |

## Alternatives considered

Other names: say so and I rename; nothing depends on them yet.

## Meanwhile

The names are in use on the branch and in the golden `api/plugins-ag-ui.api.md`.

## Outcome

Accepted as proposed; the names are in the glossary. Accepted as well: types of our own instead of an optional peer, the viewport in `context` only, no answer to a call of an unknown tool. ADR-0017 says now how a change of the state is confirmed.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
