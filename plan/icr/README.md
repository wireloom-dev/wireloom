# Interface change requests

A request for a change outside the paths your work package owns: a contract, a shared file, another work package's file, a dependency, a sealed test fixture. See [PROTOCOL.md](../PROTOCOL.md#interface-change-requests) for the process.

File name: `WP-xxx-<short-topic>.md`, created on the branch of the requesting work package. `node tools/plan/board.mjs --icr` lists every open request across all branches.

Keep the request small and concrete. The integrator should be able to decide in a few minutes.

## Template

```markdown
# WP-xxx: <what you need, in one line>

Status: open
Requested by: <agent name> on <YYYY-MM-DD>
Blocks: <deliverable or acceptance criterion of your brief, or "nothing, nice to have">

## Need
<What you cannot do with the contracts and files as they are.>

## Smallest change that would work
<Exact file, symbol and signature. A diff is ideal.>

## Alternatives considered
<Including "do nothing" and what that costs.>

## Meanwhile
<What you do until this is answered: which part continues, which part waits.>

## Outcome
<Filled in by the integrator: accepted / declined, commit, and the reason.>
```

Change `Status:` to `accepted`, `declined` or `done` when the integrator answers.
