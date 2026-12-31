# ADR-0039: An application may let an agent write code

Status: Accepted (owner) · Date: 2026-12-30 · Concerns: [ADR-0017](0017-agent-tools.md), [ADR-0037](0037-agents-and-the-canvas.md), [ADR-0038](0038-full-access.md)

## Context

With ADR-0038 an agent sets everything a developer sets except functions, which it can only choose by name. The owner wants the application to decide about code as well: the library gives the possibility, and whoever uses it answers for it.

Code an agent writes runs as the person who has the page open. It can read the page and call the server of the application, and the agent may have been told what to write by a text of somebody else. A setting with code that is saved with a diagram runs for everybody who opens it.

## Decision

1. `withAgentCode()` in `@wireloom/primitives/agent-code` turns it on. It is no part of `access: 'full'`: an application says yes to code by itself, and a review finds the import.
2. It adds the command `flow.runCode`. The code gets `flow`, the API of `injectFlow()`, and `runtime`, the services of the flow. A result goes back as plain data, an error as its text.
3. Where a setting of `flow.setSettings` is a function, it takes `{ code }`. It is saved as text, as it was sent.
4. Every run and every function is consequential, so `confirm` is asked and sees the code.
5. By default a function is made with `new Function()`. The option `compile` replaces it, for an interpreter or a check.
6. Nothing of it runs on the server, whatever `compile` is. There it would have the rights of the server.
7. HTML attributes such as `onclick` stay refused, and A2UI takes no code. `flow.runCode` can do what they would.

## Consequences

- An application without the import has nothing in it that runs a text as code, and needs no `'unsafe-eval'`.
- This is the only place in the library that makes code from text. The lint rule stays on everywhere else.
- There is no sandbox. `flow` and `runtime` are live objects, and code that has them has the page.
- A function an agent has written and that throws later fails like one of the application.

## Alternatives considered

- As a part of full access: one word would open styles and code, and the risks are not alike.
- Only a hook without a default: every application would write the same line with `new Function()`.
- A sandbox in the library: a frame cannot share live objects, and an interpreter is larger than the rest of the package. `compile` leaves both open.
