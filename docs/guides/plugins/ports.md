# Typed ports

`wlPorts` on the flow says which types of ports fit together. `wlPort` on a handle says what it is, and `portMax` how many edges it takes.

::sample plugins/ports/editor.ts

::example typed-ports

## The rules

A source fits a target when both have the same type, or when the type of the target `accepts` the one of the source.

| Type | Takes |
|---|---|
| `integer: {}` | integers |
| `number: { accepts: ['integer'] }` | numbers and integers |
| `text: { accepts: '*' }` | everything |

It counts in one direction: an integer goes into a number, a number does not go into an integer. Name both in each other's `accepts` if it should.

- A handle without a type has no rules, and fits everything that has room.
- A type that is not in the list fits itself.
- `portMax` counts all edges at the handle. An edge that is being moved does not count against its own maximum.

## Who is asked

The rules are a [`canConnect` guard](/guides/transactions-and-guards). A drag, a connection with two clicks and an edge that is moved ask it, and so does an [agent](/guides/agents). `isValidConnection` and the guards of your application are asked as well, and **all of them have to agree**.

Edges you write yourself, with `addEdges()` or to the bound array, are not checked. Neither are edges that are there when the rules change. `injectPorts().explain(edge)` tells you what is wrong with one.

## Why not?

A guard answers yes or no. `injectPorts().refusal` is a signal with the reason:

| Field | |
|---|---|
| `reason` | `type` or `full` |
| `handle` | the handle that refuses |
| `source`, `target` | the two ports |
| `max` | how many edges the handle takes, for `full` |
| `message` | the reason in words |

It is set while the pointer is over a port that refuses, and after a connection was tried. The next one clears it. It says nothing when the application has refused and not the ports, and nothing about what an agent tried: the agent gets its own answer.

A screen reader says the message when a connection was refused. So do not make a live region of your own for it. Say it in your words with `portMessage`; an empty text says nothing.

## Styling

`wlPort` writes attributes to its handle. Nothing in the library reads them.

| Attribute | When |
|---|---|
| `data-wl-port="number"` | always |
| `data-wl-port-full` | the port has as many edges as it takes |
| `data-wl-port-fits="true"`, `"false"` | while somebody connects: whether it could end here |

```css
[data-wl-port='number'] {
  background: #2458c5;
}

[data-wl-port-fits='false'] {
  opacity: 0.25;
}
```

They change without running the view of a node.

## Types from the data

With `portOf` one function says what every handle is, instead of `wlPort` on each. `wlPort` wins where there is both.

::sample plugins/ports/port-of.ts

Use it as well when agents connect nodes, or when `onlyRenderVisibleElements` is on: a `wlPort` in a node that is not rendered is not known.

## On the server

The types and the full ports are in the HTML of the server, so your stylesheet applies before a script has run.
