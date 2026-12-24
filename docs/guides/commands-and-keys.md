# Commands and key bindings

A command is a named action: `selection.delete`, `viewport.fitView`. Keys, buttons and agents run commands, so an action is written once.

## Run a command

`flow.commands.execute(id, input)`, or `injectFlowCommands()` in a component inside the flow. `canExecute(id)` is a signal for the `disabled` state of a button.

## Add a command

Give it an `id` and `execute`. `execute` runs in the injection context of the flow. With `tool`, a description and a schema of the input, an [agent](/guides/agents) can call it too.

## Bind keys

`withKeymap()` maps chords to command ids. Write modifiers first: `Mod+Shift+z`. `Mod` is Command on macOS and Control elsewhere. `null` removes a binding.

The deletion, selection, pan and zoom keys are also inputs: `[deleteKeyCode]`, `[selectionKeyCode]`, `[panActivationKeyCode]`. By default the keys of a flow are heard on the whole document. With `keyScope="element"` only the flow that holds the focus hears them.

::sample duplicate-command.ts

## Live

D marks the selected tasks as done; X deletes.

::example keys-and-commands
