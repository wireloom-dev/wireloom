---
'@wireloom/plugins': minor
---

Forms in nodes: `injectNodeForm()` for Signal Forms and `bindNodeForm()` for Reactive Forms edit the data of a node, one transaction per edit. `joinFieldEdits` makes one step of the undo out of what is typed into a field.
