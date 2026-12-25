---
'@wireloom/primitives': patch
'@wireloom/devtools': patch
---

The developer tools show how many nodes and edges a frame has really written. In development builds the flow tells it to the debug log; before, the panel worked it out from the transactions and missed what an application writes itself.
