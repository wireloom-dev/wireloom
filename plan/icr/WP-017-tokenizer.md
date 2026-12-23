# WP-017: a tokenizer to count what an agent reads

Status: declined
Requested by: agent-017 on 2026-12-23
Blocks: US-017-04, the token figures (they are lower bounds now)

## Need
The story asks for the size of the flow description in tokens. No tokenizer is a dependency of the project or installed on this machine, and WP-017 may add only the AG-UI and A2UI packages.

## Smallest change that would work
A development dependency such as `gpt-tokenizer` in the spike (or in the kernel's test tooling for WP-031), used by `spikes/017-agent-interfaces/src/test/measure.unit.ts`. It would still not be the tokenizer of any particular model.

## Alternatives considered
Keep the lower bound: the decisions (paging is required, compact text beats JSON by half) rest on characters and do not change with the tokenizer.

## Meanwhile
The measurement reports characters and the number of pre-tokenizer pieces, labelled as a lower bound.
Declined 2026-12-23: no decision depends on the exact count, and no tokenizer would match every model. The character figures and the labelled lower bound stand; US-017-04 is accepted on them.
