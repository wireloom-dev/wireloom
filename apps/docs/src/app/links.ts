/**
 * The address of a page, for an `href`. Guides link from the root, `/guides/theming`; without the first slash the
 * link starts at the `<base>` of the site, which on GitHub Pages is the name of the repository.
 */
export function siteLink(href: string): string {
  if (href === '/') return './';
  return href.startsWith('/') ? href.slice(1) : href;
}
