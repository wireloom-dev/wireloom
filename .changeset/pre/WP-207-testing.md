---
'@wireloom/primitives': minor
'@wireloom/core': minor
---

Testing support for applications, in `@wireloom/core/testing` and `@wireloom/primitives/testing`. `FlowHarness`, `NodeHarness`, `EdgeHarness` and `HandleHarness` find the parts of a flow by id, report their state, and connect, drag, click and delete as a user does. `SampleDriver` feeds the input of a flow with a pointer, a wheel and keys, without a browser. `provideWireloomTesting()` makes a flow repeatable: ids count up, sizes and handle positions come from the test, time is a `ManualClock`, and transitions jump. Nothing in it needs a test runner or `@angular/cdk`.
