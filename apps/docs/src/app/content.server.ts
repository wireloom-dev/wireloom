// The content of the site, read while the site is prerendered. The tools are loaded by their path in the
// workspace, so that neither they nor the TypeScript compiler they use are bundled.
import { isDevMode } from '@angular/core';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Content } from './content';

interface ContentTools {
  buildContent(root: string): Promise<Content>;
}

let cached: Promise<Content> | undefined;

async function read(): Promise<Content> {
  const root = process.cwd();
  const file = pathToFileURL(join(root, 'apps/docs/tools/content.mjs')).href;
  const tools = (await import(/* @vite-ignore */ file)) as ContentTools;
  return tools.buildContent(root);
}

/** A broken guide or an undocumented export rejects, and with it the build. */
export function loadContent(): Promise<Content> {
  // A development server reads again, so that an edited guide shows on the next request.
  if (isDevMode()) return read();
  return (cached ??= read());
}
