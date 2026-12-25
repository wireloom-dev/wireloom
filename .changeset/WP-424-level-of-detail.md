---
'@wireloom/renderers': minor
---

`levelOfDetail` takes the elements of small nodes out of the page instead of hiding them, and draws a rectangle with the label of the node, on the canvas and with WebGL. Panning over thousands of nodes and the memory they need get several times better. Above the zoom the elements come back in slices, the ones in view first. While a node is a picture, a screen reader, the `Tab` key and the search of the browser do not find it. `levelOfDetail.label` gives the text. And a drag of one node in a large graph no longer costs more with the number of its edges.
