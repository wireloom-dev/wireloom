import { RenderMode, type ServerRoute } from '@angular/ssr';
import { loadContent } from './content.server';
import { EXAMPLES, GALLERY } from './examples.generated';
import { NO_SUCH_PAGE } from './no-such-page';

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'examples', renderMode: RenderMode.Prerender },
  {
    path: 'examples/:example',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: () => Promise.resolve(GALLERY.map(({ name }) => ({ example: name }))),
  },
  {
    path: 'guides/:slug',
    renderMode: RenderMode.Prerender,
    // Listing the pages reads all content, so a broken guide or an undocumented export fails the build here.
    getPrerenderParams: async () => {
      const { guides } = await loadContent();
      for (const [slug, guide] of Object.entries(guides)) {
        for (const block of guide?.blocks ?? []) {
          if (block.kind === 'example' && !EXAMPLES[block.name]) {
            throw new Error(`docs/guides/${slug}.md: the example "${block.name}" is not listed: run pnpm examples:generate.`);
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
  { path: '404', renderMode: RenderMode.Prerender },
  NO_SUCH_PAGE,
];
