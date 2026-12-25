# WP-027: names of the connect session, and the node index for gestures

Status: done
Requested by: agent-027 on 2026-12-23
Blocks: nothing here. The second point is needed by WP-130 and WP-131.

## Need
1. The brief describes the session and its flags and names only `isConnectionValid`. Public names come from the glossary.
2. The session finds the closest handle with `getClosestHandle`, which takes a `SpatialIndex<InternalNode>`. The contract
   `SpatialService` has such an index behind it (WP-106) but does not hand it out: `handlesNear` returns handles and
   neither the preference for the opposite type nor the node of the start handle.

## Smallest change that would work
1. In `docs/architecture/glossary.md`, below **interaction session**: "**connect session** | `connectSession`, started with
   a `ConnectInput` (`drag`, `click` or `reconnect`). A `ConnectHandle` is a handle with what the application allows it.
   `getHandleConnectionFlags(progress, handle)` gives the flags of a handle; `ConnectionProgress` is a connect state or
   the same three facts from `ConnectionState` and the options."
2. In `packages/primitives/src/lib/contracts/spatial-service.ts`, and in its fake:

   ```ts
   /** The nodes by place, for the sessions of the kernel. Up to date when it is read; only this service writes to it. */
   abstract readonly nodeIndex: SpatialIndex<InternalNode>;
   ```

## Alternatives considered
For 2, a function in the geometry of the session instead of an index: every caller would have to repeat the search rules.
WP-130 could also fill an index of its own, which doubles the work of every node change.

## Meanwhile
Everything is implemented under these names, and the session takes the index as part of its geometry.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
