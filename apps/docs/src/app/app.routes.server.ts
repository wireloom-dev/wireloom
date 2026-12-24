import { RenderMode, type ServerRoute } from '@angular/ssr';
import { loadContent } from './content.server';
import { EXAMPLES } from './examples';

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  {
    path: 'guides/:slug',
    renderMode: RenderMode.Prerender,
    // Listing the pages reads all content, so a broken guide or an undocumented export fails the build here.
    getPrerenderParams: async () => {
      const { guides } = await loadContent();
      for (const [slug, guide] of Object.entries(guides)) {
        for (const block of guide?.blocks ?? []) {
          if (block.kind === 'example' && !EXAMPLES[block.name]) {
            throw new Error(`docs/guides/${slug}.md: apps/docs/src/app/examples.ts does not list "${block.name}".`);
          }
        }
      }
      return Object.keys(guides).map((slug) => ({ slug }));
    },
  },
  {
    path: 'reference/:entry',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () => (await loadContent()).entries.map(({ id }) => ({ entry: id })),
  },
  { path: '**', renderMode: RenderMode.Server },
];
