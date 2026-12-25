# WP-195: a larger size budget for the agent tools

Status: done
Requested by: agent-195 on 2026-12-24
Blocks: the gate `size budget` of `pnpm verify`

## Need
`pnpm size` fails: `primitives-agent-tools` has 12,102 B, minified and compressed, of 8,000 B. The stub had 3,054 B, nearly all of it the texts of the built-in commands.

What the bytes are, measured by leaving one module out at a time (they share a dictionary, so the parts do not add up exactly):

| Part | Bytes |
|---|---|
| texts and schemas of the built-in commands | 1,700 |
| texts and schemas of the graph commands | about 2,500 |
| edits: flags, guards, preview, placement, handles | 3,600 |
| reads: filters, pages, projection | about 1,000 |
| the catalogue, the call path, the confirmation, plain results | about 2,100 |

The main entry did not grow, and an application without agents loads none of this.

## Smallest change that would work
In `tools/build/size-budgets.json`: `"primitives-agent-tools": 13000`.

## Alternatives considered
- Shorter descriptions: a third of the bytes are texts, and they are what makes a model choose the right tool. Without any text the entry would still be near the budget.
- Drop `graph.patch`: it is the general case of the one edit engine, so leaving it out saves little.
- Load the graph commands on the first call: the catalogue needs their texts and schemas at once, and a call would have to wait for the network.

## Meanwhile
Nothing was changed outside the paths of the work package. The change was not made; every other gate was run.

## Outcome

Accepted 2026-12-24: 13,000 B. The old number was set when the entry was a stub. An application without agents loads none of it.

Done, checked in the review of WP-310: see `tools/build/size-budgets.json`.
