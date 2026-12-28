# WP-322: early clicks, and collaboration over a network

Two open points before 1.0.0.

## A click while the page arrives

The test "a click before any script has come reaches the part it was on" failed now and then in Firefox on GitHub (run 51859498585). It was a fault of the library and not of the test or of Firefox.

Angular records early clicks with a small script in front of the application. On a page with a portal, `*wlPortal` moved it behind the application, because Angular changes the scripts there after it has written the paths for hydration ([the report for Angular](../../docs/architecture/angular-issue-projected-content.md)). Whoever clicked after the content was on the screen and before the end of the HTML had come clicked in vain.

`*wlPortal` now puts the script into a hidden `<div>` where it is. It runs first, and what Angular adds or removes inside that element changes no path outside.

| Click while the HTML stops behind the application | Chromium | Firefox |
| --- | --- | --- |
| Before | lost, 4 of 4 | lost, 4 of 4 |
| After | `e2e/ssr/replay.spec.ts`, "a click while the page still arrives is replayed", on four pages | the same |

The failure itself did not come back in 100 local runs of the old code. That this was its cause follows from the state of the page, which was the same: the button was still waiting for hydration, and no click had been recorded.

## Collaboration over a network

`1.0.0-rc.0` as it is on npm, in an application of its own, with Ada in Chromium and Ben in Firefox and a real server between them. The `awareness` of both providers fits `CollabAwareness` for the compiler too.

| Provider | Delay each way | Passed |
| --- | --- | --- |
| `y-websocket` 3.1.0, `y-protocols` 1.0.7, and a small server of our own for its protocol | 0 ms | 12 of 12 |
| the same | 150 ms | 12 of 12 |
| `@hocuspocus/provider` and `@hocuspocus/server` 4.11.0 | 0 ms | 12 of 12 |

The twelve: two people open a new document at the same moment; each sees the other; a drag is seen while it goes on, with the cursor; both drag different nodes, and the same node, at the same time; undo takes back one's own step only; the server goes away, both go on and it comes back; both see each other after that; one disconnects by hand, edits and connects again; a third person comes late; a reload; at the end the documents are equal and nobody had an error.

Nothing had to be changed. Two waits belong to the providers:

- After a reconnect and then a reload, `y-websocket` lists somebody twice for up to 30 seconds. It happens with `y-protocols` alone: a client that comes back counts as updated and not as added, so the server does not know which connection it belongs to.
- Hocuspocus took about half a minute to connect again after its server had been away.

These checks are not in the repository: they need `y-websocket`, `y-protocols`, `ws` and Hocuspocus as development dependencies. Not tested: a server on another machine, more than three people, and a diagram with thousands of nodes over a network.

## Yjs is a required peer

`@wireloom/collab` named `yjs` as an optional peer, because the import rule and the size script knew only optional ones. The package does not load without it, and npm said nothing when it was missing. It is a required peer now. `wl/layers` accepts a required library in a package with one entry point, and reports an optional one there. The other packages were right: each optional library of `layout` and `plugins` is imported by an entry point of its own.
