# WP-196: `confirm` hears that the agent does not wait any more

Status: done
Requested by: agent-195 on 2026-12-24
Blocks: "When the agent cancels the call, the pending confirmation is closed" (US-196-06), in part

## Need

When an agent ends its call, the flow stops waiting: the call ends with `unavailable`, and a yes that comes later changes nothing. The dialog of the application stays on the screen, because `confirm` gets the name and the input of the call and nothing that tells it about the end. The user answers a question nobody asked any more. `FlowToolCall` is in `packages/primitives/agent-tools`, a path of WP-195.

## Smallest change that would work

`FlowToolCall` gets `signal: AbortSignal`. It aborts when the agent ends the call and when the flow goes. An application that ignores it works as before.

The diff has the example `agent-confirm-delete`, whose dialog closes then, with a test. On this branch it passed the specs of the agent tools, of `webmcp` and of the examples, and is reverted. `primitives-agent-tools` was 12,117 B of 13,000 with it, 15 B more; the main entry did not change. `pnpm api:update` adds the one line to `api/primitives-agent-tools.api.md`.

```diff
diff --git a/apps/examples/src/app/examples/agents/ask-user.ts b/apps/examples/src/app/examples/agents/ask-user.ts
index d703385..3565efd 100644
--- a/apps/examples/src/app/examples/agents/ask-user.ts
+++ b/apps/examples/src/app/examples/agents/ask-user.ts
@@ -17,12 +17,16 @@ export class Questions {
    * Asks the user.
    *
    * @param call - what an agent wants to do
-   * @returns whether it may. A second question answers the first one with no
+   * @returns whether it may. A second question answers the first one with no, and so does the end of the call
    */
   ask(call: FlowToolCall): Promise<boolean> {
     this.answer(false);
     return new Promise((answer) => {
-      this.current.set({ call, answer });
+      const question = { call, answer };
+      this.current.set(question);
+      call.signal.addEventListener('abort', () => {
+        if (this.current() === question) this.answer(false);
+      });
     });
   }
 
diff --git a/apps/examples/src/app/examples/agents/pages.spec.ts b/apps/examples/src/app/examples/agents/pages.spec.ts
index 887bc7f..0aef95f 100644
--- a/apps/examples/src/app/examples/agents/pages.spec.ts
+++ b/apps/examples/src/app/examples/agents/pages.spec.ts
@@ -149,6 +149,21 @@ it('agent-confirm-delete: deletes only what the user allows, whoever the agent i
   expect(flow.edgeIds()).toEqual([]);
 });
 
+it('agent-confirm-delete: the question goes when the agent does not wait any more', async () => {
+  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
+    this.open = true;
+  };
+  const { agent, element, flow, shows } = await open(AgentConfirmDelete);
+  const stop = new AbortController();
+  const call = agent.call('graph_remove', { nodes: ['draft-1'] }, { signal: stop.signal });
+  await shows('dialog', 'draft-1');
+  stop.abort();
+  expect(await call).toMatchObject({ ok: false, error: { code: 'unavailable' } });
+  await flow.settle();
+  expect(element.querySelector('dialog')?.open).toBe(false);
+  expect(flow.nodeIds()).toHaveLength(3);
+});
+
 it('agent-two-flows: a tool changes the flow of its prefix only', async () => {
   const { agent, element, fixture, flow } = await open(AgentTwoFlows, 'done');
   const add = { nodes: [{ id: 'new', data: { label: 'New' } }] };
diff --git a/packages/primitives/agent-tools/agent-tool-options.ts b/packages/primitives/agent-tools/agent-tool-options.ts
index 6e91c43..c1a56a3 100644
--- a/packages/primitives/agent-tools/agent-tool-options.ts
+++ b/packages/primitives/agent-tools/agent-tool-options.ts
@@ -28,6 +28,8 @@ export interface FlowToolCall {
   readonly title?: string;
   /** The input, already checked against the schema. */
   readonly input: unknown;
+  /** Aborts when nobody waits for the answer any more: the agent ended the call, or the flow has gone. */
+  readonly signal: AbortSignal;
 }
 
 /** Options of `withAgentTools()`. */
diff --git a/packages/primitives/agent-tools/default-flow-tools.ts b/packages/primitives/agent-tools/default-flow-tools.ts
index f2ff972..5fd8ba1 100644
--- a/packages/primitives/agent-tools/default-flow-tools.ts
+++ b/packages/primitives/agent-tools/default-flow-tools.ts
@@ -167,7 +167,7 @@ export class DefaultFlowTools extends FlowTools {
       }
       return undefined;
     }
-    const call = { name, command, ...(title !== undefined && { title }), input };
+    const call = { name, command, ...(title !== undefined && { title }), input, signal: AbortSignal.any([...ends]) };
     const asked = runInInjectionContext(this.injector, () => confirm(call));
     const answer = await until(Promise.resolve(asked), ends);
     // When the wait has ended, the question whether the tool is available has the answer.
diff --git a/packages/primitives/src/lib/tools/flow-tools.spec.ts b/packages/primitives/src/lib/tools/flow-tools.spec.ts
index 6693c66..ec41920 100644
--- a/packages/primitives/src/lib/tools/flow-tools.spec.ts
+++ b/packages/primitives/src/lib/tools/flow-tools.spec.ts
@@ -522,7 +522,13 @@ describe('a consequential command', () => {
     expect(asked).toEqual([]);
     expect(await result('graph_remove', { nodes: ['a'] })).toMatchObject({ nodes: ['a'], edges: ['ab'] });
     expect(asked).toEqual([
-      { name: 'graph_remove', command: 'graph.remove', title: 'Delete nodes and edges', input: { nodes: ['a'] } },
+      {
+        name: 'graph_remove',
+        command: 'graph.remove',
+        title: 'Delete nodes and edges',
+        input: { nodes: ['a'] },
+        signal: expect.any(AbortSignal) as AbortSignal,
+      },
     ]);
     expect(await call('graph_remove', { nodes: ['b'] })).toMatchObject({ error: { code: 'rejected' } });
     // Wrong input asks nobody.
```

## Alternatives considered

- Listen to the event `toolcancel` of the browser in the application: it names the draft outside the binding, and works for one protocol only.
- Do nothing: safe for the diagram, confusing for the user.

## Meanwhile

The rest of the criterion is met and tested: the wait ends, nothing changes, and a late answer is ignored. The question of the example stays until it is answered.

## Outcome

Accepted 2026-12-24 as proposed, with the example and its test.

Done, checked in the review of WP-310: see `api/primitives-agent-tools.api.md`.
