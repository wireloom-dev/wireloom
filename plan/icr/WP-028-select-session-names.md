# WP-028: names of the select session, and two decisions about what it selects

Status: done
Requested by: agent-028 on 2026-12-23
Blocks: nothing. WP-140 uses the names.

## Need
1. The brief describes the session and the rules of selecting and names none of them. Public names come from the glossary.
2. The session differs from React Flow in two cases, and a deviation needs a place where it is written down.
3. US-028-07 says that select all selects every element that is selectable. Read literally, that includes hidden nodes
   and edges, which nobody can click and no marquee selects. Delete after `Mod+a` would then remove what nobody sees.

## Smallest change that would work
1. In `docs/architecture/glossary.md`, below **connect session**: "**select session** | `selectSession`, the marquee. Its
   state holds the `Marquee` with the rectangle to show. `selectOnClick`, `selectOnDragStart`, `selectAll`,
   `clearSelection` and `replaceSelection` are the other rules: functions from the `SelectedIds` to `SelectionChanges`.
   `getSelectionBounds` is the rectangle of the nodes-selection box."
2. In the table of differences in `docs/architecture/public-api.md`:

   | Upstream | Here | Why |
   |---|---|---|
   | A second marquee whose first frame finds the same nodes as the last frame of the one before selects nothing (React) | Every marquee starts from an empty selection | Upstream clears the selection and then compares with a set it kept from the previous marquee. |
   | A marquee whose pointer is cancelled keeps following the pointer (React) | It ends and the selection from before comes back | A gesture that is cancelled undoes what it did. |
3. Decide whether select all leaves out hidden elements. If it should, it is one condition in `selectAll`.

## Alternatives considered
For 2, copying upstream: a session would need the result of the session before it, to keep a node unselected that lies in
the rectangle.

## Meanwhile
Everything is implemented under these names. `selectAll` follows the story as written and includes hidden elements.

## Outcome

Accepted 2026-12-23. Point 3: select all leaves out hidden elements. The story says so now, and `selectAll` has the condition and a test.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
