---
'@wireloom/elements': minor
---

The flow as a custom element, for pages that are no Angular application. `defineWireloomElement()` defines `<wire-loom-element>`: the inputs of `<wire-loom>` are its properties, the outputs are its events, and `instance` has the commands. A host draws its own nodes with a function in `nodeTypes`, in plain JavaScript, React or Vue.
