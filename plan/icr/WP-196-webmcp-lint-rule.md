# WP-196: a lint rule that keeps the names of WebMCP in one file

Status: done
Requested by: agent-195 on 2026-12-24
Blocks: "no file outside the binding names a symbol of the browser API or of the Angular WebMCP API (lint)" (brief, US-196-07)

## Need

`packages/primitives/webmcp/web-mcp-binding.ts` is the only shipped file that names WebMCP. Nothing keeps it so: the rules are in `tools/lint`, a shared path.

## Smallest change that would work

One more entry in the list `everywhere`, so it holds for every TypeScript file: `modelContext`, `toolManager`, `WebMCP` and Angular's `…ExperimentalWebMcp…` as an identifier or as a string. Three exceptions: the binding, the specs next to it (a stand-in for the browser), and `e2e/agents` (the suite against the real one, with a tool and a form Angular registers).

`registerTool` is not in the list. Without one of the objects above nobody can reach it, and another protocol may use the name.

With the diff `eslint` over `packages apps e2e tools` had no finding and `pnpm lint:fixtures` passed (40 tests, four of them new). It is reverted on this branch.

```diff
diff --git a/tools/lint/config.mjs b/tools/lint/config.mjs
index c4775e3..bb3e3dd 100644
--- a/tools/lint/config.mjs
+++ b/tools/lint/config.mjs
@@ -26,8 +26,16 @@ const TESTS = ['**/*.spec.ts', '**/*.test-d.ts', '**/testing/**', '**/testing-in
 
 const SIGNAL_MEMBERS = 'input|output|model|inject|viewChild|viewChildren|contentChild|contentChildren';
 
+/** WebMCP is a draft and Angular's functions for it are experimental, so one file names them (ADR-0017). */
+const WEB_MCP = '/^(modelContext|toolManager|WebMCP|.*ExperimentalWebMcp.*|experimentalWebMcp.*)$/';
+const webMcp = {
+  selector: `:matches(Identifier[name=${WEB_MCP}], Literal[value=${WEB_MCP}])`,
+  message: 'Only packages/primitives/webmcp/web-mcp-binding.ts names the browser API or the Angular API of WebMCP.',
+};
+
 /** Restrictions that hold for every TypeScript file, tests included. */
 const everywhere = [
+  webMcp,
   {
     selector:
       'Decorator > CallExpression[callee.name=/^(Input|Output|ViewChild|ViewChildren|ContentChild|ContentChildren|HostBinding|HostListener|NgModule)$/]',
@@ -168,6 +176,15 @@ export default tseslint.config(
     files: ['packages/primitives/src/lib/input/element-registry.ts', 'packages/primitives/src/lib/utils/is-typing.ts'],
     rules: { 'wl/no-dom-behaviour': 'off' },
   },
+  {
+    files: ['packages/primitives/webmcp/web-mcp-binding.ts'],
+    rules: { 'no-restricted-syntax': ['error', ...library.filter((rule) => rule !== webMcp)] },
+  },
+  {
+    // A stand-in for the browser, and the suite against the real one.
+    files: ['packages/primitives/webmcp/**/*.spec.ts', 'e2e/agents/**/*.ts'],
+    rules: { 'no-restricted-syntax': ['error', ...everywhere.filter((rule) => rule !== webMcp)] },
+  },
   {
     files: ['packages/primitives/src/lib/clock/**/*.ts'],
     rules: { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' },
diff --git a/tools/lint/rules.test.mjs b/tools/lint/rules.test.mjs
index bdf6926..835c181 100644
--- a/tools/lint/rules.test.mjs
+++ b/tools/lint/rules.test.mjs
@@ -23,6 +23,7 @@ const eslint = new ESLint({
 
 const KERNEL = 'packages/kernel/src/lib/graph/fixture.ts';
 const PRIM = 'packages/primitives/src/lib/node/fixture.ts';
+const WEBMCP = 'packages/primitives/webmcp/fixture.ts';
 const KIT = 'packages/core/src/lib/nodes/fixture.ts';
 
 /** [name, file, code, rule that must fire] */
@@ -100,6 +101,14 @@ const bad = [
     'no-restricted-globals',
   ],
   ['raw HTML', KIT, "export const f = (e: Element) => { e.innerHTML = ''; };", 'no-restricted-syntax'],
+  ['the browser API of WebMCP', WEBMCP, 'export const f = (d: any) => d.modelContext;', 'no-restricted-syntax'],
+  ['the draft of WebMCP by its name', WEBMCP, "export const name = 'toolManager';", 'no-restricted-syntax'],
+  [
+    'the WebMCP functions of Angular',
+    'apps/examples/src/app/fixture.ts',
+    "export { declareExperimentalWebMcpTool } from '@angular/core';",
+    'no-restricted-syntax',
+  ],
   ['a class suffix', KIT, 'export class NodeComponent { readonly id = 1; }', 'no-restricted-syntax'],
   [
     'a writable injected dependency',
@@ -134,6 +143,11 @@ const good = [
     'packages/core/src/lib/panel/fixture.spec.ts',
     "export * from '../../../../primitives/src/lib/testing-internal';",
   ],
+  [
+    'WebMCP in its binding',
+    'packages/primitives/webmcp/web-mcp-binding.ts',
+    'export const f = (d: { modelContext: unknown }) => d.modelContext;',
+  ],
   ['the kit importing a public entry', KIT, "export * from '@wireloom/primitives';"],
 ];
```

## Alternatives considered

- A check in `e2e/agents` or a spec that searches the sources: it runs later, says less, and every agent would find it by surprise.
- Do nothing: the next example or plugin may name `document.modelContext`, and a change of the draft then touches more than one file.

## Meanwhile

The branch keeps the rule by hand: a search for these names finds the binding, the two specs and `e2e/agents` only.

## Outcome

Accepted 2026-12-24 as proposed, with its fixtures.

Done, checked in the review of WP-310: see `tools/lint/config.mjs`.
