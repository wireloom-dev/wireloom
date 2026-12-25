# WP-414: the names of the custom element in the glossary

Status: done
Requested by: agent-414 on 2026-12-24
Blocks: nothing

## Need
The public names of `@wireloom/elements` are not in `docs/architecture/glossary.md`, which is a shared file.

## Smallest change that would work
A section after "Renderers (`@wireloom/renderers`)":

```md
## Custom element (`@wireloom/elements`)

| Name | What it is |
|---|---|
| `defineWireloomElement(name?, options?)` | Defines the element. Does nothing on a server, or when the name is taken. |
| `<wire-loom-element>`, `WireloomElement` | The flow as a custom element, and its type. `instance` has the commands and queries. |
| `WireloomElementOptions`, `ElementPart` | What all elements of a name have: `parts`, `plugins`, `features`, `providers`; and a part, alone or with its inputs. |
| `WireloomElementProperties`, `WireloomElementEventMap`, `InputsOf` | The properties and the events of the element, and the inputs of a component as plain values. |
| `HostNodeTemplate`, `HostNodeTypes` | A function of the host that draws the nodes of a type, and the map of them. |
| `HostNode`, `HostNodeProps`, `HostHandleOptions` | What that function gets: `props`, `instance`, `watch()` and `handle()`; the properties of its node; the options of a handle. |
```

"Host" is the page around the element, whatever it is written in.

## Alternatives considered
`registerNodeTemplate(type, template)` as a global function: two elements of a page could not draw the same type differently, and `nodeTypes` is the name everybody knows.

## Meanwhile
Everything is implemented under these names.

## Outcome

Accepted as proposed; the names are in the glossary. The element is built with `createApplication()` and `createComponent()` and not with `@angular/elements`: accepted too, the reasons are in `plan/reports/WP-414.md`.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
