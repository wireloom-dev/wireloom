# WP-021: error codes 104 and 105, two names, and in-place updates of an index

Status: done
Requested by: agent-021 on 2026-12-23
Blocks: nothing, nice to have

## Need
1. The brief wants an error code for every finding of `validateGraph`. `model/errors.ts` has codes for a duplicate id (101), a cycle (103) and an edge without an end (006), but none for a missing parent or for a child listed before its parent.
2. The briefs name no function for two things the runtime needs: the number `auto` z-index mode gives each root parent, and the update of the child index for one node.
3. `docs/standards/quality.md` allows writing into an argument only for `…Into` functions. The stub of `updateConnectionLookup` already updates its index in place, because a copy of the index per edge would cost what the index saves. The child index does the same.

## Smallest change that would work
In `packages/kernel/src/lib/model/errors.ts`:

```ts
error104: (id: string, parentId: string): string => `The parent "${parentId}" of node "${id}" does not exist.`,
error105: (id: string, parentId: string): string => `Node "${id}" is listed before its parent "${parentId}".`,
```

and the two names in the list of `model.spec.ts`. `GraphIssue['code']` is `ErrorCode | '104' | '105'` and needs no change afterwards.

In `docs/architecture/glossary.md`, kernel section:

- `indexRootParents(nodes)`: the `rootParentIndex` option of `resolveNodeGeometry` by node id, for `zIndexMode: 'auto'`.
- `indexChildren(nodes)`, `updateChildIndex(index, added, removed)`: the parent-to-children index and its update in place.

In `docs/standards/quality.md`, extend the exception in "No mutation of arguments": "and `updateChildIndex` and `updateConnectionLookup` update the index they are given; the sets and maps in it are replaced, never changed".

## Alternatives considered
Report both parent problems under an existing code: 012 is about a node that was removed, and nothing fits the order. Return a new index from every update: proportional to the number of parents or handles per edge added.

## Meanwhile
Everything is implemented with these codes and names. Nothing waits.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/kernel/src/lib/model/errors.ts`.
