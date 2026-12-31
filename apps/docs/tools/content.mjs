// The guides of docs/guides, as the pages of the site: parsed, with their samples read and their links checked.
//   node apps/docs/tools/content.mjs             fails on a broken guide without building the site
//   node apps/docs/tools/content.mjs --search    also writes what the search and the version picker of the site read
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { exampleFile, readGallery } from './examples.mjs';
import { parseInline, parseMarkdown, plain, slug } from './markdown.mjs';
import { buildReference } from './reference.mjs';

export { slug };

const readSource = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trimEnd();

/** A TSDoc text as paragraphs of inline parts. A link in it is not checked: it names symbols, not pages. */
export function docText(text) {
  return text
    .replace(/\{@link(?:code|plain)?\s+([^}|]+?)(?:\s*\|\s*([^}]+))?\s*\}/g, (_, target, label) => `\`${label ?? target}\``)
    .split(/\n\s*\n/)
    .filter((paragraph) => paragraph.trim() !== '')
    .map((paragraph) => parseInline(paragraph.replace(/\s*\n\s*/g, ' '), () => {}));
}

/** The links of a tree of blocks. */
function linksOf(value) {
  if (Array.isArray(value)) return value.flatMap(linksOf);
  if (typeof value !== 'object' || value === null) return [];
  return [...(value.href ? [value.href] : []), ...Object.values(value).flatMap(linksOf)];
}

/**
 * Reads the guides.
 *
 * @param root the workspace
 * @param entries the ids of the reference pages a guide may link to
 * @returns `{ nav: [{ title, pages: [{ slug, title }] }], guides: { [slug]: { title, blocks } } }`
 * @throws on a guide outside the Markdown subset, a missing sample or a link to no page
 */
export function readGuides(root, entries) {
  const directory = join(root, 'docs/guides');
  const samples = join(root, 'apps/docs/src/samples');
  const sections = JSON.parse(readFileSync(join(directory, 'nav.json'), 'utf8'));
  const guides = {};
  const used = new Set();
  const names = readdirSync(directory, { recursive: true }).map((file) => String(file).replaceAll('\\', '/'));
  for (const name of names.filter((file) => file.endsWith('.md')).sort()) {
    const file = `docs/guides/${name}`;
    const blocks = parseMarkdown(readFileSync(join(directory, name), 'utf8'), file);
    const [first] = blocks;
    if (first?.kind !== 'heading' || first.level !== 1) throw new Error(`${file}: a guide starts with "# Title".`);
    for (const block of blocks.filter((candidate) => candidate.kind === 'sample')) {
      const path = join(samples, block.name);
      if (!existsSync(path)) throw new Error(`${file}: there is no sample apps/docs/src/samples/${block.name}.`);
      used.add(block.name);
      block.text = readSource(path);
    }
    // A live example is the component of the examples application; the page shows its source beside it.
    for (const block of blocks.filter((candidate) => candidate.kind === 'example')) {
      block.file = exampleFile(root, block.name, file);
      block.text = readSource(join(root, block.file));
    }
    // `plugins/history.md` is the page `plugins-history`.
    guides[name.slice(0, -3).replaceAll('/', '-')] = { title: plain(first.text), blocks };
  }

  // A section with a directory ends with its pages that nobody listed, so that the author of a plugin adds a file
  // and edits no shared one.
  const listed = sections.flatMap((section) => section.pages);
  for (const { directory: prefix, pages } of sections) {
    if (!prefix) continue;
    pages.push(...Object.keys(guides).filter((page) => page.startsWith(`${prefix}-`) && !listed.includes(page)));
  }

  const nav = sections.map(({ title, pages }) => ({
    title,
    pages: pages.map((page) => {
      if (!guides[page]) throw new Error(`docs/guides/nav.json: there is no guide "${page}".`);
      return { slug: page, title: guides[page].title };
    }),
  }));
  for (const page of Object.keys(guides)) {
    if (!sections.some((section) => section.pages.includes(page))) throw new Error(`docs/guides/nav.json does not list "${page}".`);
  }

  for (const [page, guide] of Object.entries(guides)) {
    for (const href of linksOf(guide.blocks).filter((link) => link.startsWith('/'))) {
      const [path, anchor] = href.split('#');
      const [, kind, target] = path.split('/');
      const there =
        kind === 'guides'
          ? guides[target]?.blocks.some((block) => !anchor || (block.kind === 'heading' && block.id === anchor))
          : entries.includes(target);
      if (!there) throw new Error(`docs/guides/${page}.md: the link "${href}" leads nowhere.`);
    }
  }

  // A sample nobody shows is dead text that still has to compile.
  const unused = readdirSync(samples, { recursive: true })
    .map((file) => String(file).replaceAll('\\', '/'))
    .filter((file) => /\.(ts|css)$/.test(file) && !used.has(file));
  if (unused.length > 0) throw new Error(`No guide shows the sample(s) ${unused.join(', ')}.`);

  return { nav, guides };
}

/** The source of each example of the gallery. Its guide has to exist. */
function readSources(root, guides) {
  return Object.fromEntries(
    readGallery(root).map(({ name, guide }) => {
      if (!guides[guide]) throw new Error(`apps/docs/src/gallery.json: there is no guide "${guide}" for "${name}".`);
      const file = exampleFile(root, name, 'apps/docs/src/gallery.json');
      return [name, { file, text: readSource(join(root, file)) }];
    }),
  );
}

/** What the search looks through: the pages, their headings and every export. */
export function searchIndex({ nav, guides, entries }) {
  return [
    ...nav.flatMap(({ title: section, pages }) =>
      pages.flatMap(({ slug: page, title }) => [
        { title, in: section, href: `guides/${page}` },
        ...guides[page].blocks
          .filter((block) => block.kind === 'heading' && block.level > 1)
          .map((block) => ({ title: plain(block.text), in: title, href: `guides/${page}#${block.id}` })),
      ]),
    ),
    ...entries.flatMap(({ id, specifier, symbols }) =>
      symbols
        .filter((symbol) => !symbol.from)
        .map(({ name }) => ({ title: name, in: specifier, href: `reference/${id}#${name}` })),
    ),
  ];
}

/** The reference with its TSDoc texts cut into parts. */
async function readReference(root) {
  const { entries, problems } = await buildReference(root);
  if (problems.length > 0) throw new Error(`reference:\n${problems.join('\n')}`);
  for (const entry of entries) {
    for (const symbol of entry.symbols) {
      symbol.doc = docText(symbol.doc);
      symbol.members = symbol.members.map(({ name, doc }) => ({ name, doc: docText(doc) }));
      symbol.tags = symbol.tags
        .filter(({ name }) => ['param', 'returns', 'default', 'deprecated', 'experimental', 'example'].includes(name))
        .map(({ name, text }) => ({ name, text: name === 'example' ? [[{ code: text }]] : docText(text) }));
    }
  }
  return entries;
}

let reference;

/**
 * Everything the site shows. The reference is read once per process: it changes with a build of the
 * libraries. The guides are read every time.
 *
 * @throws when a guide is broken or an export is undocumented
 */
export async function buildContent(root) {
  const entries = await (reference ??= readReference(root));
  const { nav, guides } = readGuides(
    root,
    entries.map((entry) => entry.id),
  );
  return { nav, guides, entries, sources: readSources(root, guides) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const content = await buildContent(process.cwd());
  const { guides } = content;
  if (process.argv.includes('--search')) {
    writeFileSync(join(process.cwd(), 'apps/docs/public/search.json'), JSON.stringify(searchIndex(content)));
    // Only this version, until versions.mjs puts the others beside it.
    const { version } = JSON.parse(readFileSync(join(process.cwd(), 'packages/core/package.json'), 'utf8'));
    writeFileSync(
      join(process.cwd(), 'apps/docs/public/versions.json'),
      JSON.stringify([{ version: version.split('.').slice(0, 2).join('.'), path: '' }]),
    );
  }
  console.log(`content: ${String(Object.keys(guides).length)} guides are well formed.`);
}
