// What a page shows, and where it comes from: the server reads the guides and the reference
// (apps/docs/tools), and hands each page its part through the state of hydration.
import { InjectionToken, TransferState, inject, makeStateKey, type Type } from '@angular/core';
import type { ResolveFn } from '@angular/router';
import { EXAMPLES } from './examples.generated';

export type Inline = string | { code: string } | { strong: true; parts: Inline[] } | { href: string; parts: Inline[] };

export type Block =
  | { kind: 'heading'; level: number; id: string; text: Inline[] }
  | { kind: 'paragraph'; text: Inline[] }
  | { kind: 'list'; ordered: boolean; items: Inline[][] }
  | { kind: 'table'; head: Inline[][]; rows: Inline[][][] }
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'sample'; name: string; text: string }
  | { kind: 'example'; name: string; file: string; text: string };

export interface Section {
  title: string;
  pages: { slug: string; title: string }[];
}

export interface ApiSymbol {
  name: string;
  kind: string;
  doc: Inline[][];
  tags: { name: string; text: Inline[][] }[];
  signature: string;
  /** The id of the entry point that explains a symbol this one only passes on. */
  from: string;
  members: { name: string; doc: Inline[][] }[];
}

export interface ApiEntry {
  id: string;
  specifier: string;
  symbols: ApiSymbol[];
}

export interface Content {
  nav: Section[];
  guides: Record<string, { title: string; blocks: Block[] } | undefined>;
  entries: ApiEntry[];
}

export interface Page {
  nav: Section[];
  entries: { id: string; specifier: string; count: number }[];
  guide?: { title: string; blocks: Block[] };
  entry?: ApiEntry;
}

/** Reads everything; provided on the server only. */
export const CONTENT_SOURCE = new InjectionToken<() => Promise<Content>>('docs content');

/** The page of an address, and the components its live examples need. */
export const pageResolver: ResolveFn<{ page: Page; examples: Record<string, Type<unknown>> }> = async (route) => {
  const state = inject(TransferState);
  const source = inject(CONTENT_SOURCE, { optional: true });
  const slug = route.paramMap.get('slug');
  const id = route.paramMap.get('entry');
  const key = makeStateKey<Page>(`page:${slug ?? ''}:${id ?? ''}`);
  let page = state.get<Page | null>(key, null);
  if (!page) {
    const content = await source?.();
    const guide = slug === null ? undefined : content?.guides[slug];
    const entry = content?.entries.find((candidate) => candidate.id === id);
    page = {
      nav: content?.nav ?? [],
      entries: (content?.entries ?? []).map((candidate) => ({
        id: candidate.id,
        specifier: candidate.specifier,
        count: candidate.symbols.length,
      })),
      ...(guide ? { guide } : {}),
      ...(entry ? { entry } : {}),
    };
    state.set(key, page);
  }
  const names = page.guide?.blocks.flatMap((block) => (block.kind === 'example' ? [block.name] : [])) ?? [];
  const loaded = await Promise.all(
    names.map(async (name) => {
      const load = EXAMPLES[name];
      if (!load) throw new Error(`The example "${name}" is not listed: run pnpm examples:generate.`);
      return [name, (await load()).default] as const;
    }),
  );
  return { page, examples: Object.fromEntries(loaded) };
};
