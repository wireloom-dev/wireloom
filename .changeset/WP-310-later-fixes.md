---
'@wireloom/kernel': minor
'@wireloom/primitives': patch
'@wireloom/core': patch
---

Fixes of React Flow 13.1.0. The messages `node.a11yDescription.default` and `node.a11yDescription.keyboardDisabled` have the texts their names say; an application that overrides one of them has to swap them. A modifier key whose release the page did not hear, for example behind a tool for screenshots, no longer stays held. A key combination works again and again while its modifier stays down, and a key counts as held while others come and go. The text of the attribution cannot be selected.
