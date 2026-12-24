# Agent tools: a guide for authors

`withAgentTools()` lets an AI agent use a flow. This guide is for the person who decides what an agent may do, and for the author of a command an agent should call. The decisions behind it are in [ADR-0017](../../../docs/adr/0017-agent-tools.md) and [ADR-0026](../../../docs/adr/0026-agent-tool-contract.md).

## What an agent gets

- Every command that describes itself, or the ones `expose` names. `graph.addNodes` becomes the tool `graph_addNodes`, with `prefix` in front.
- A tool is there while its command can run. The catalogue, `injectFlowTools().tools()`, is a signal and follows `canExecute`.
- What an agent reads passes `project` first. A search looks only at what `project` leaves, so it cannot find out what is hidden.
- What an agent edits keeps to the rules for people: `draggable`, `deletable`, `connectable`, `selectable`, the extents, the grid, and the guards. It cannot change these flags.

`skipped` names what an edit left alone, and why. When an edit did nothing at all, the call is refused with the code `rejected` and the same reasons as issues.

## Make a command a tool

```ts
provideFlowCommand({
  id: 'tasks.complete',
  title: 'Complete tasks',
  execute: ({ ids }: { ids: string[] }) => inject(TaskService).complete(ids),
  tool: {
    description:
      'Marks tasks as done. Only nodes of the type "task" can be done; graph_find with that type returns their ids. ' +
      'The result names what is done now, and in `skipped` what is not and why.',
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 100, description: 'Ids of task nodes.' },
      },
      required: ['ids'],
      additionalProperties: false,
    },
    readOnly: false,
    consequential: false,
    untrustedContent: false,
  },
});
```

The three statements:

| Statement | `true` when | Then |
|---|---|---|
| `readOnly` | it changes nothing, not even the selection or the view | an agent may call it without care |
| `consequential` | it destroys work or cannot be taken back. It may be a function of the checked input | `confirm` is asked first |
| `untrustedContent` | the result has texts that users wrote: ids, labels, `data` | an agent does not take them for instructions |

Development mode reports a command that is exposed and has no description, a schema with a keyword nobody checks, two tools with one name, and a result that is not plain data.

### The description

A model knows nothing but the description. Say, in this order:

1. What the tool does, in one sentence that starts with a verb. Name things as the user sees them.
2. When to use it, and when to use another tool instead.
3. Where the ids in its input come from.
4. What it leaves alone, and what the result says.

Use short sentences. Stay under 500 characters where you can, and never above 1,000: every description of the catalogue is sent with every request to the model.

### The schema

- The input is an object with `additionalProperties: false`. A wrong name is then an answer the model can correct, and not a field that is silently ignored.
- Give every property a description with its unit and its default. Prefer `enum` to a text that lists the values.
- Limit what can be large: `maxItems`, `maxLength`, `maximum`.
- Only the keywords of `JsonSchema` are allowed. A `default` is filled in before the command runs.
- The input is untrusted, also when it fits the schema. Check that ids exist and that the person may do this.

### The result

- Return plain data, small: ids and not whole nodes. Guidance for WebMCP is at most 1,500 characters for a result. The tools here keep to that unless the agent passes a larger `maxLength`.
- Return the ids of what you made, so that the next call can use them.
- Return `{ ..., skipped: [{ id, reason }] }` when a part was not possible. Write the reason for a model: what is wrong, and what would work.
- Throw for a defect only. The agent hears `failed` without details, and `(flowError)` gets them.

### One call is one step

Everything a command writes at once is one transaction with the origin `agent` and the name of the tool as its label, and undo takes it back as one. A command that has to wait first leaves that transaction. It reads who made the call before it waits, and writes once:

```ts
execute: async ({ ids }) => {
  const transactions = inject(FlowTransactions);
  const meta = transactions.openMeta(); // before the first `await`
  const changes = await inject(TaskService).plan(ids);
  transactions.transact(() => transactions.commit(changes), meta);
  return { done: ids };
};
```

An error before the write, or in it, then leaves the diagram as it was.

## Let an agent do more than a person

The tools of the library keep to the rules for people, and there is no switch for that. When an agent should be allowed more, write a command that does exactly this one thing. The transaction does not ask for flags:

```ts
provideFlowCommand({
  id: 'layout.tidy',
  execute: () => {
    // The user cannot drag nodes in this editor. This command may move them.
    inject(FlowTransactions).commit({ nodeChanges: inject(TidyLayout).run() });
    return null;
  },
  tool: { description: 'Arranges all nodes in layers from left to right.', inputSchema: { type: 'object' } },
});
```

## Ask the user

```ts
withAgentTools({
  confirm: ({ title, input }) => inject(ConfirmDialog).ask(title, input),
});
```

`confirm` runs in the injection context of the flow and may return a promise. Only `true` is a yes. The state is checked again after the answer. No tool can answer for the user, and without `confirm` a consequential command runs.

## Where new nodes go

A node without a `position` is put below everything that has the same parent, 40 units away and from the left side of it, in rows of at least 1,000 units. The first node of an empty diagram, or of an empty parent, is at 0, 0. A node nobody has measured counts as 200 by 100. A layout plugin does better: expose its command, and an agent can call it after it has added nodes.

## Connect a protocol

An adapter needs `FlowTools` and nothing else: `tools()` for the catalogue, `call(name, input, { signal })` for a call. `call()` never rejects, and the answer is plain data. The input may be a value or its JSON text. When `signal` aborts or the flow goes away, the call ends with `unavailable`; a command that has started goes on.
