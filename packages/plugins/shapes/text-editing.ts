import type { FlowRuntime } from '@wireloom/primitives';

/*
 * How an edit starts: a double click, and Enter or F2 on the focused node. There is one registration for each flow, made
 * by the first node that has text and taken back with the last.
 */

/** One node whose text can be edited. */
export interface TextEditor {
  /**
   * Opens the editor.
   *
   * @returns whether it is open now
   */
  start(): boolean;
  /** Whether the text may be edited now. */
  canEdit(): boolean;
}

interface Editors {
  readonly nodes: Map<string, TextEditor>;
  readonly stop: () => void;
}

const flows = new WeakMap<object, Editors>();

/** The command that opens the editor of a node. */
export const editTextCommand = 'shapes.editText';

function listen(runtime: FlowRuntime): Editors {
  const nodes = new Map<string, TextEditor>();
  const editorOf = (id: string | undefined): TextEditor | undefined => {
    const editor = id === undefined ? undefined : nodes.get(id);
    return editor?.canEdit() ? editor : undefined;
  };
  const stops = [
    runtime.commands.register({
      id: editTextCommand,
      title: 'Edit the text',
      tool: {
        description:
          'Opens the text field of a shape, note, annotation or text node, so that the person at the screen can type. ' +
          'It does not change the text: use nodes.update for data.label. Returns false when the node has no text that ' +
          'may be edited.',
        inputSchema: {
          type: 'object',
          properties: { node: { type: 'string', description: 'The id of the node.' } },
          required: ['node'],
          additionalProperties: false,
        },
        outputSchema: { type: 'boolean' },
        readOnly: true,
      },
      execute: (input: unknown) => editorOf((input as { node: string }).node)?.start() ?? false,
    }),
    runtime.keymap.bind({
      keyCode: ['Enter', 'F2'],
      command: editTextCommand,
      // Only on the node itself: Enter belongs to a button or a field inside it.
      when: ({ target, event }) => {
        const id = target?.owner?.kind === 'node' ? target.owner.id : undefined;
        return (
          editorOf(id) !== undefined &&
          !runtime.options.get('disableKeyboardA11y')() &&
          event.composedPath()[0] === runtime.elements.elementOf('node', id ?? '')
        );
      },
      inputFor: ({ target }) => ({ node: target?.owner?.id }),
      actInsideInputWithModifier: false,
    }),
    runtime.input.addGesture({
      name: 'shapes-text',
      // Before the double click zooms.
      priority: 1,
      doubleClick: ({ part, target }) => {
        if (part.kind !== 'node') return false;
        // A double click in the open field selects a word, and reaches this too.
        return editorOf(target.owner?.id)?.start() ?? false;
      },
    }),
  ];
  return {
    nodes,
    stop: () => {
      for (const stop of stops) stop();
    },
  };
}

/**
 * Lets the text of a node be edited.
 *
 * @param runtime - the services of the flow
 * @param id - the node
 * @param editor - how to open it
 * @returns takes it back
 */
export function addTextEditor(runtime: FlowRuntime, id: string, editor: TextEditor): () => void {
  const flow = runtime.commands;
  const editors = flows.get(flow) ?? listen(runtime);
  flows.set(flow, editors);
  editors.nodes.set(id, editor);
  return () => {
    if (editors.nodes.get(id) !== editor) return;
    editors.nodes.delete(id);
    if (editors.nodes.size > 0) return;
    editors.stop();
    flows.delete(flow);
  };
}
