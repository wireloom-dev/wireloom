# WP-400: the site test finds its guides on the disk

Status: done
Requested by: agent-400 on 2026-12-24
Blocks: nothing

## Need
`apps/docs/src/e2e/site.spec.ts` reads the guides from `docs/guides/nav.json`. The section "Plugins" has a directory now, and a page in it needs no line in that file, so the test would not open the guide of a plugin. The file belongs to WP-320.

Also a choice for you: an extension that is not written yet has a page in the reference with its name and nothing else, 31 pages at the moment. The test wants a page for each golden, so they are there. The second patch leaves them out, and the first allows for that.

## Smallest change that would work
The site suite passed with both patches (37 tests).

```diff
diff --git a/apps/docs/src/e2e/site.spec.ts b/apps/docs/src/e2e/site.spec.ts
index 0e95b28..d1638e4 100644
--- a/apps/docs/src/e2e/site.spec.ts
+++ b/apps/docs/src/e2e/site.spec.ts
@@ -4,12 +4,15 @@ import { readFileSync, readdirSync } from 'node:fs';
 import { developmentUrl } from './playwright.config';
 
 const root = new URL('../../../../', import.meta.url);
-const nav = JSON.parse(readFileSync(new URL('docs/guides/nav.json', root), 'utf8')) as { pages: string[] }[];
-const paths = [
-  '/',
-  ...nav.flatMap((section) => section.pages.map((slug) => `/guides/${slug}`)),
-  ...readdirSync(new URL('api/', root)).map((file) => `/reference/${file.replace('.api.md', '')}`),
-];
+/** Every guide on the disk: `plugins/history.md` is the page `plugins-history`. */
+const guides = readdirSync(new URL('docs/guides/', root), { recursive: true, encoding: 'utf8' })
+  .filter((file) => file.endsWith('.md'))
+  .map((file) => file.slice(0, -3).replaceAll(/[\\/]/g, '-'));
+/** Every entry point that exports something: an extension that is not written yet has a golden and no page. */
+const references = readdirSync(new URL('api/', root))
+  .filter((file) => /^export /m.test(readFileSync(new URL(`api/${file}`, root), 'utf8')))
+  .map((file) => file.replace('.api.md', ''));
+const paths = ['/', ...guides.map((slug) => `/guides/${slug}`), ...references.map((id) => `/reference/${id}`)];
 
 /** Everything the page says from now on. */
 function listen(page: Page): string[] {
```

```diff
diff --git a/apps/docs/tools/reference.mjs b/apps/docs/tools/reference.mjs
index 9a98820..21a1dc8 100644
--- a/apps/docs/tools/reference.mjs
+++ b/apps/docs/tools/reference.mjs
@@ -99,7 +99,7 @@ export async function buildReference(root, toolchain = root) {
   for (const entry of points) {
     for (const symbol of exportsOf(entry)) if (!homes.has(resolve(symbol))) homes.set(resolve(symbol), entry.id);
   }
-  const entries = points.map((entry) => {
+  const entries = points.flatMap((entry) => {
     const specifier = specifierOf(entry);
     const goldenFile = join(root, 'api', `${entry.id}.api.md`);
     const golden = existsSync(goldenFile) ? readFileSync(goldenFile, 'utf8') : '';
@@ -142,7 +142,8 @@ export async function buildReference(root, toolchain = root) {
         problems.push(`${specifier}: ${name} is in the golden and not exported by the build.`);
       }
     }
-    return { id: entry.id, specifier, symbols };
+    // An extension that is not written yet has a package and no page.
+    return symbols.length > 0 ? [{ id: entry.id, specifier, symbols }] : [];
   });
   return { entries, problems };
 }
```
## Outcome

Accepted 2026-12-24, both patches: an extension that is not written yet has no page.

Done, checked in the review of WP-310: see `apps/docs/src/e2e/site.spec.ts`.
