# WP-423: names of the compute package, a line in the layout guide, and what was measured

Status: done
Requested by: agent-423 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The glossary does not have the names `@wireloom/compute` exports, and the page that helps to choose a layout engine does not lead to the kernel. `docs/architecture/beyond-parity.md` says which kernels are to come, and only one did.

## Smallest change that would work

1. `docs/architecture/glossary.md`, a section after "Layout":

   ```markdown
   ## Compute (`@wireloom/compute`)

   | Name | Meaning |
   |---|---|
   | **kernel** (compute) | A calculation in WebAssembly with a fallback in JavaScript that gives the same results. Not `@wireloom/kernel`. |
   | `injectCompute()`, `Compute`, `ComputeOptions` | The kernels for the caller: `forceLayout(graph, signal)` and `backend`. The application makes the worker. |
   | `serveCompute()`, `ComputePort` | The side of the worker. |
   | `ComputeBackend` | What a result was computed in: `'wasm'` or `'js'`. |
   | `ForceGraph`, `ForceNode`, `ForceEdge`, `ForceLayout` | The plain data of a force layout. A `LayoutGraph` is a `ForceGraph`, and a `ForceLayout` is a `LayoutResult`. |
   ```

2. `docs/guides/plugins/layout.md`, a last row in the table "Engine":

   ```markdown
   | `injectCompute().forceLayout` | [`@wireloom/compute`](/guides/plugins-compute) | none | graphs without a direction, from some hundred nodes on |
   ```

3. `docs/architecture/beyond-parity.md`, "Where WASM fits": the table and the rule on SharedArrayBuffer.

   ```markdown
   `@wireloom/compute` (WP-423) ships one kernel, loaded on demand in a worker: a whole force layout, twice as fast as the same algorithm in JavaScript and with the same results to the last bit.

   Not in WebAssembly, after a measurement ([report](../../plan/reports/WP-423.md)): orthogonal routing, where most of the gain comes from typed arrays; layered layout, which spends its time in maps of strings; and a SharedArrayBuffer path, which saves less than 0.1 ms of a layout.
   ```

## Alternatives considered

An engine in `@wireloom/layout` that wraps the kernel, such as `computeEngine()`. It would save an application one line, and make one package a peer of the other.

## Meanwhile

The names are in use on the branch and in `api/compute.api.md`. The guide of the package links to the layout guide.

## Outcome

Done as asked, with the numbers per browser in `beyond-parity.md`.
