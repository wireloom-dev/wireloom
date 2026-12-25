# WP-195: the types of the read commands say what the schemas allow

Status: done
Requested by: agent-195 on 2026-12-24
Blocks: nothing

## Need
`graph.describe` accepts `ids`, `rect` and `maxLength`, as `describeFlow` of the kernel does, and `graph.getNodes`, `graph.getEdges` and `graph.find` accept `maxLength`. An agent sees them in the schemas. `FlowCommandMap` does not have them, so TypeScript refuses `commands.execute('graph.describe', { rect })`.

## Smallest change that would work
In `packages/primitives/src/lib/types/commands.ts`:

```diff
 export interface ElementsQuery {
   /** How many to read. */
   limit?: number;
+  /** How many characters the answer has at most. */
+  maxLength?: number;
 }
```

```diff
   'graph.describe': {
-    input: { type?: string; search?: string; around?: string; cursor?: string; limit?: number } | undefined;
+    input: (Omit<ElementsQuery, 'connectedTo'> & { around?: string; rect?: Rect }) | undefined;
     result: string;
   };
```

`Rect` comes from `@wireloom/kernel` and is imported there already. Tried locally: the repository type checks. Types only, no bytes. The API report of the main entry changes: `pnpm build:libs && pnpm api:update`.

## Alternatives considered
- Leave them out of the schemas: an agent could not ask for what is on the screen, and an adapter could not choose the length.

## Meanwhile
`agent-tools/graph-read.ts` has wider types of its own, `DescribeInput` and `ReadInput`. They can go when this is accepted.

## Outcome

Accepted 2026-12-24 as proposed. The types of `graph-read.ts` are gone.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/types/commands.ts`.
