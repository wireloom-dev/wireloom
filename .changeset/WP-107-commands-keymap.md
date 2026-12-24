---
'@wireloom/kernel': minor
'@wireloom/primitives': minor
---

Commands and keys work. `injectFlowCommands()` runs a command by name and says with a signal whether it can run; `provideFlowCommand()` and `withCommands()` add or replace commands at any level, and `flow.setInteractive` locks the diagram. `withKeymap()` binds, rebinds and removes shortcuts, the key options of xyflow are bindings in the same keymap, and `injectKeyPress()` tells whether a key is held. The kernel has `parseKeyCode` and `matchKeyCode`.
