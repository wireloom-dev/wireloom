# WP-022: accept that a merged transaction can lose the array order in two cases

Status: done
Requested by: agent-022 on 2026-12-23
Blocks: part of US-022-05, "applying the result of `mergeTransactions` equals applying the merged transactions one after another", and the same property of `coalesce`

## Need

A list of changes has the upstream meaning: removals first, a remove wins over every other change of its element, then the adds. Two sequences of transactions cannot be written as one such list:

1. Remove `a`, later add `a` again. One after another, `a` ends at the end of the array (or at its index). In one list the remove would win and `a` would be lost, so the merge writes a `replace`: the value is right, `a` keeps its old place.
2. Insert `x` at index 1, later remove an element before it. The index should drop by one, but the changes do not say where the removed element was.

Every element always ends with the right value. Only its place in the array differs.

## Smallest change that would work

In `plan/manifest/stories/engine-kernel.mjs`, US-022-05: "equals applying the merged transactions one after another; the array order may differ when an element is removed and added again, or removed after another one was inserted at an index". No code changes.

## Alternatives considered

- Let an `add` with an `index` win over a `remove` of the same id. Contradicts US-022-02 and solves only the first case.
- A new change type that moves an element. It would solve the first case, but xyflow has no such type, so ported handlers would not know it.
- Give `mergeTransactions` the entities before the first transaction. It would solve the second case only.

## Meanwhile

Implemented and documented as described; the property tests compare the values always and the order in every other case. Nothing waits. WP-100 holds the state before a live transaction, so `invert(merged.nodeChanges, before)` gives it an exact inverse in every case (tested).

## Outcome

Accepted 2026-12-23: the criterion now names the two cases. Values are always right.

Done, checked in the review of WP-310: see `plan/manifest/stories/engine-kernel.mjs`.
