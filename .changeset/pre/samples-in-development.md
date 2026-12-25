---
'@wireloom/primitives': patch
---

`InputPipeline.dispatch()`, which the `SampleDriver` of `@wireloom/primitives/testing` feeds, is part of development builds only and does nothing in a production build. The driver throws there and says that it needs a development build.
