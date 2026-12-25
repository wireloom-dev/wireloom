# WP-410: the names of the forms and of the ports in the glossary

Status: done
Requested by: agent-410 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The two entry points export names the glossary does not have.

## Smallest change that would work

`docs/architecture/glossary.md`, in the section for the plugins:

| Name | Meaning |
|---|---|
| `injectNodeForm(schema, options)` | A Signal Form that edits the `data` of a node (`@wireloom/plugins/forms`). Options `nodeId`, `label`, `defaults`. |
| `bindNodeForm(group, options)` | Makes a Reactive Form edit the `data` of a node. Options `nodeId`, `label`. |
| `NodeFormOptions`, `NodeSignalFormOptions` | The options of the two. |
| `joinFieldEdits` | A `HistoryGroup`: what is typed into one field is one step. |
| `WlPorts`, `[wlPorts]`, `#x="wlPorts"` | The rules for typed ports (`@wireloom/plugins/ports`), on the flow or its provider. Inputs `portOf`, `portMessage`; `refusal`, `explain()`. |
| `WlPort`, `[wlPort]`, `#x="wlPort"` | The type of a handle. Input `portMax`; `full`, `fits`. Writes `data-wl-port`, `data-wl-port-full`, `data-wl-port-fits`. |
| `injectPorts()`, `FlowPorts` | The ports of the flow: `refusal`, `explain(connection)`. |
| **port** | A handle with a type, and maybe a maximum of connections. |
| `Port`, `PortType`, `PortTypes` | What a handle is; what a type accepts and is called; the types of a flow by name. |
| `PortRefusal` | Why a connection is refused: `reason`, `handle`, `source`, `target`, `max`, `message`. |
| `PortResolver`, `PortMessage` | The functions for `portOf` and `portMessage`. |

## Alternatives considered

Other names: say so and I rename; nothing depends on them yet.

## Meanwhile

The names are in use on the branch and in the goldens `api/plugins-forms.api.md` and `api/plugins-ports.api.md`.

## Outcome

Accepted as proposed; the names are in the glossary. An invalid value stays in its field and is not written: right, the data of a diagram should be valid at any time.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
