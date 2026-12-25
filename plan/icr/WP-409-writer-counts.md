# WP-409: the writer says how much it has written

Status: done
Requested by: agent-409 on 2026-12-24
Blocks: nothing. US-409-03 is met with numbers that are worked out from the transactions

## Need

The panel counts the nodes and edges written in each frame. ADR-0032 has one writer per flow, and it knows the number, but nothing public tells it: `takeWrites()` is for the writer only, and taking them a second time would lose writes.

The panel therefore works it out: the elements of the transaction, the descendants of a moved node, and the edges of both. That misses what is written without a transaction, such as an array the application replaces, and it cannot show that the writer wrote more than it had to, which is what somebody who looks at this number wants to know.

## Smallest change that would work

`packages/primitives/src/lib/writer/default-flow-writer.ts`, in the pass of `start()`, for development builds only, as the arbitration trace does it:

```diff
         untracked(() => {
           const nodes = this.nodes.takeWrites();
           this.again('node', nodes.keys());
-          this.again('edge', this.edges.takeWrites(nodes));
+          const edges = [...this.edges.takeWrites(nodes)];
+          this.again('edge', edges);
+          if (ngDevMode) this.diagnostics.log('written', nodes.size, edges.length);
         });
```

with `private readonly diagnostics = inject(FlowDiagnostics);`. The panel already listens to `diagnostics.log` while it is open and would use the line where it comes.

## Alternatives considered

- A public counter on `FlowWriter`: a contract for one reader, and work in production.
- Do nothing: the numbers stay an estimate, and the guide says how they are counted.

## Meanwhile

The panel shows the numbers from the transactions.

## Outcome

Accepted, for development builds only. It waits for the second round on speed, which changes the writer (`perf/second-round`), and is on the list of WP-310 with the line in the panel that uses it.

Done 2026-12-24 in WP-310 as proposed. The diagnostics are injected where the line is written, so nothing of it is left in production, and the panel no longer works the numbers out.
