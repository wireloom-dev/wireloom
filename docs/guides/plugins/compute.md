# Compute kernels

`@wireloom/compute` does heavy arithmetic for a flow in a worker, in WebAssembly where the browser has it. Today that is one kernel: a force layout for large networks.

```sh
npm install @wireloom/compute@next @wireloom/layout@next
```

::sample plugins/compute/network-map.ts

**Your application makes the worker**, because its build has to see that line. The file of the worker needs two:

::sample plugins/compute/compute.worker.ts

There is nothing to configure. The WebAssembly is inside the JavaScript of the package, in a part that loads with the first task, so no server has to know the type of a `.wasm` file and no build has to copy one.

::example force-layout

## What you get

[`injectCompute()`](/reference/compute#injectCompute) has `forceLayout()`, which takes nodes with their sizes and edges, and answers with places. Linked nodes pull, all nodes push, and they keep a distance. The graph a [layout engine](/guides/plugins-layout) gets is what it takes, so one line makes an engine of it, as above. The nodes then travel, and undo takes the whole layout back in one step.

| Option of the graph | What it does | Default |
|---|---|---|
| `repulsion` | how much two nodes push each other away | 800 |
| `steps` | how many steps a new layout takes; one that goes on from an earlier layout takes a third | 300 |
| `nodeSpacing` | the least space between two nodes | 50 |
| `layerSpacing` | the space an edge wants between its two nodes | 50 |
| `incremental` | start from where the nodes are | `false` |

A node with `fixed: true` stays, and the others arrange themselves around it. The same graph gives the same layout every time.

## Is it worth it?

How long the page waits for a new layout with 300 steps, with the way to the worker and back. In Chromium on a desktop computer (Intel Core i9-10900KF):

| Nodes | WebAssembly | The same in JavaScript | `forceEngine()` in a worker |
|---|---|---|---|
| 200 | 16 ms | 35 ms | 208 ms |
| 1,000 | 138 ms | 297 ms | 1,194 ms |
| 5,000 | 1,004 ms | 2,206 ms | 8,214 ms |

Most of the gain over `forceEngine()` is another algorithm, and WebAssembly doubles it. In Firefox it is 2.6 to 2.9 times as fast as the same in JavaScript, in WebKit 1.7 to 1.8 times. Your application grows by 2 kB (compressed), and 9 kB more load with the first task.

`forceEngine()` of `@wireloom/layout/d3-force` arranges a graph in much the same way with a well-known library. Take it when you need one of the other forces of d3.

## With and without WebAssembly

The same calculation exists in JavaScript, and it takes over when the browser has no WebAssembly, when the security policy forbids it, or when the memory is not enough. The results are the same **to the last bit**, so a layout does not depend on where it was computed. `compute.backend()` says which one it was, `'wasm'` or `'js'`.

## Content Security Policy

With a policy, WebAssembly needs one word in `script-src`:

```text
Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'
```

`'wasm-unsafe-eval'` permits WebAssembly and nothing else; it does not permit `eval()`. A worker follows the policy **its own file** is served with, so send the header with the scripts too, not only with the page. The worker is a file of your application, so `worker-src 'self'` is enough for it.

Without the word nothing breaks: the calculation runs in JavaScript.

## Without a worker

For a few nodes, or in a test, leave the worker out. The page then computes by itself and does not answer meanwhile:

::sample plugins/compute/in-the-page.ts

## When something goes wrong

| What happens | What you see |
|---|---|
| The worker cannot be made, its file is missing, or it breaks down | every open call rejects with the error, and the next call starts a new worker |
| The `AbortSignal` you gave is aborted | the call rejects with its reason; the worker is ended when nobody else waits for it |
| The component is destroyed | open calls reject with an `AbortError`, and the worker ends |
| Several calls at the same time | one worker answers them one after the other |
| A number is `NaN` or infinite | it counts as 0 |
| An edge leads to a node that is not in the graph | it does not count |
| The page is rendered on a server | no worker starts, nothing is loaded, and the nodes stay where they are |
