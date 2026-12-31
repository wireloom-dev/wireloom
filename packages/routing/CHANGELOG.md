# @wireloom/routing

## 1.1.0

### Patch Changes

- Updated dependencies [42d393e]
  - @wireloom/kernel@1.1.0
  - @wireloom/primitives@1.1.0
  - @wireloom/core@1.1.0

## 1.0.0

### Minor Changes

- 0ceb0ff: `workerRouter()`, `serveRouter()` and `RouterPort` come from `@wireloom/routing/worker`. The history makes one step of what is typed into one field of a node without being asked; `joinFieldEdits` has moved from `@wireloom/plugins/forms` to `@wireloom/plugins/history`. `injectEdgeContext()` has the signal `endpoints`, with the six values the path functions take: `getBezierPath(this.edge.endpoints())`.
- 72124e1: Transactions have a new origin, `derived`, for what a plugin computes from the rest of the state. The history leaves it out, and the edge routing uses it, with the label `route`, for ways that follow an array the application has written.
- a87304e: Edge routing. `withEdgeRouting()` leads the edges of the types you name around nodes, draws edges that share a line side by side and puts bridges where they cross. The ways are written in the step that moves a node, so undo takes them back with it, and only edges near the change are routed again. `orthogonalRouter()` finds the ways, `workerRouter()` and `serveRouter()` run it or a router of your own in a worker, and `EdgeRouter` is the contract.

### Patch Changes

- 83693f5: `orthogonalRouter()` finds the same ways in less time: the edges of a flow take two thirds of it, long ones among many nodes half.
- Updated dependencies [f496952]
- Updated dependencies [8ed45e8]
- Updated dependencies [6601f68]
- Updated dependencies [a7a0d9c]
- Updated dependencies [ca12d75]
- Updated dependencies [63a0ded]
- Updated dependencies [07be74b]
- Updated dependencies [5c5e2bc]
- Updated dependencies [6601f68]
- Updated dependencies [e9a7f60]
- Updated dependencies [4bf3431]
- Updated dependencies [37d5440]
- Updated dependencies [a787fdd]
- Updated dependencies [05bc9d3]
- Updated dependencies [5e8c5da]
- Updated dependencies [7dbecc7]
- Updated dependencies [636a281]
- Updated dependencies [8d1c9f2]
- Updated dependencies [7772950]
- Updated dependencies [a3bae66]
- Updated dependencies [ee5f57f]
- Updated dependencies [6cb5d2e]
- Updated dependencies [c19d185]
- Updated dependencies [f1c3556]
- Updated dependencies [48ea6f4]
- Updated dependencies [78a0f6a]
- Updated dependencies [e77f767]
- Updated dependencies [b63f7e9]
- Updated dependencies [831a11b]
- Updated dependencies [8af591d]
- Updated dependencies [f12d5fe]
- Updated dependencies [3fb4f8d]
- Updated dependencies [efe1c46]
- Updated dependencies [fd7b258]
- Updated dependencies [47c297f]
- Updated dependencies [7171ce0]
- Updated dependencies [1f50d74]
- Updated dependencies [8ae653f]
- Updated dependencies [0ab899a]
- Updated dependencies [7fb8880]
- Updated dependencies [218579a]
- Updated dependencies [f8ad707]
- Updated dependencies [24cdf62]
- Updated dependencies [a61d16b]
- Updated dependencies [2b879ad]
- Updated dependencies [dee176e]
- Updated dependencies [db6160a]
- Updated dependencies [059f44d]
- Updated dependencies [fe4eeae]
- Updated dependencies [f785b1d]
- Updated dependencies [5b90191]
- Updated dependencies [5de5013]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [0ceb0ff]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [2a47dc5]
- Updated dependencies [94b780a]
- Updated dependencies [f8ad707]
- Updated dependencies [0f94e2e]
- Updated dependencies [8cafd44]
- Updated dependencies [2abec7d]
- Updated dependencies [3a276d9]
- Updated dependencies [1985742]
- Updated dependencies [1985742]
- Updated dependencies [c0e8f86]
- Updated dependencies [967242a]
- Updated dependencies [94b780a]
  - @wireloom/primitives@1.0.0
  - @wireloom/core@1.0.0
  - @wireloom/kernel@1.0.0

## 1.0.0-rc.1

### Patch Changes

- Updated dependencies [8cafd44]
  - @wireloom/primitives@1.0.0-rc.1
  - @wireloom/core@1.0.0-rc.1
  - @wireloom/kernel@1.0.0-rc.1

## 1.0.0-rc.0

### Minor Changes

- 0ceb0ff: `workerRouter()`, `serveRouter()` and `RouterPort` come from `@wireloom/routing/worker`. The history makes one step of what is typed into one field of a node without being asked; `joinFieldEdits` has moved from `@wireloom/plugins/forms` to `@wireloom/plugins/history`. `injectEdgeContext()` has the signal `endpoints`, with the six values the path functions take: `getBezierPath(this.edge.endpoints())`.
- 72124e1: Transactions have a new origin, `derived`, for what a plugin computes from the rest of the state. The history leaves it out, and the edge routing uses it, with the label `route`, for ways that follow an array the application has written.
- a87304e: Edge routing. `withEdgeRouting()` leads the edges of the types you name around nodes, draws edges that share a line side by side and puts bridges where they cross. The ways are written in the step that moves a node, so undo takes them back with it, and only edges near the change are routed again. `orthogonalRouter()` finds the ways, `workerRouter()` and `serveRouter()` run it or a router of your own in a worker, and `EdgeRouter` is the contract.

### Patch Changes

- 83693f5: `orthogonalRouter()` finds the same ways in less time: the edges of a flow take two thirds of it, long ones among many nodes half.
- Updated dependencies [f496952]
- Updated dependencies [8ed45e8]
- Updated dependencies [6601f68]
- Updated dependencies [a7a0d9c]
- Updated dependencies [ca12d75]
- Updated dependencies [63a0ded]
- Updated dependencies [07be74b]
- Updated dependencies [5c5e2bc]
- Updated dependencies [6601f68]
- Updated dependencies [e9a7f60]
- Updated dependencies [4bf3431]
- Updated dependencies [37d5440]
- Updated dependencies [a787fdd]
- Updated dependencies [05bc9d3]
- Updated dependencies [5e8c5da]
- Updated dependencies [7dbecc7]
- Updated dependencies [636a281]
- Updated dependencies [8d1c9f2]
- Updated dependencies [7772950]
- Updated dependencies [a3bae66]
- Updated dependencies [ee5f57f]
- Updated dependencies [6cb5d2e]
- Updated dependencies [c19d185]
- Updated dependencies [f1c3556]
- Updated dependencies [48ea6f4]
- Updated dependencies [78a0f6a]
- Updated dependencies [e77f767]
- Updated dependencies [b63f7e9]
- Updated dependencies [831a11b]
- Updated dependencies [8af591d]
- Updated dependencies [f12d5fe]
- Updated dependencies [3fb4f8d]
- Updated dependencies [efe1c46]
- Updated dependencies [fd7b258]
- Updated dependencies [47c297f]
- Updated dependencies [7171ce0]
- Updated dependencies [1f50d74]
- Updated dependencies [8ae653f]
- Updated dependencies [0ab899a]
- Updated dependencies [7fb8880]
- Updated dependencies [218579a]
- Updated dependencies [b2fc41d]
- Updated dependencies [24cdf62]
- Updated dependencies [a61d16b]
- Updated dependencies [2b879ad]
- Updated dependencies [dee176e]
- Updated dependencies [db6160a]
- Updated dependencies [059f44d]
- Updated dependencies [fe4eeae]
- Updated dependencies [f785b1d]
- Updated dependencies [5b90191]
- Updated dependencies [5de5013]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [0ceb0ff]
- Updated dependencies [0ceb0ff]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [72124e1]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [d10e766]
- Updated dependencies [2a47dc5]
- Updated dependencies [94b780a]
- Updated dependencies [8cf9d4b]
- Updated dependencies [0f94e2e]
- Updated dependencies [2abec7d]
- Updated dependencies [3a276d9]
- Updated dependencies [1985742]
- Updated dependencies [1985742]
- Updated dependencies [c0e8f86]
- Updated dependencies [967242a]
- Updated dependencies [94b780a]
  - @wireloom/primitives@1.0.0-rc.0
  - @wireloom/core@1.0.0-rc.0
  - @wireloom/kernel@1.0.0-rc.0
