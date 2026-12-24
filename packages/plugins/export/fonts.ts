/** A name without its quotation marks. */
const nameOf = (family: string): string => family.trim().replaceAll(/["']/g, '').toLowerCase();

/** A range of characters, without the differences in how browsers write it. */
const rangeOf = (text: string): string => text.replaceAll(/\s|\b0+(?=[\da-f])/gi, '').toLowerCase() || 'u+0-10ffff';

function* fontFaces(rules: () => CSSRuleList): Generator<CSSFontFaceRule> {
  try {
    for (const rule of rules()) {
      if (rule instanceof CSSFontFaceRule) yield rule;
      const sheet = rule instanceof CSSImportRule ? rule.styleSheet : rule;
      if (sheet && 'cssRules' in sheet) yield* fontFaces(() => sheet.cssRules);
    }
  } catch {
    // A sheet of another origin. Its fonts are missed by whoever needs them.
  }
}

/**
 * The rules of the fonts that are loaded and used.
 *
 * @param page - the document
 * @param used - values of `font-family`
 * @param embed - takes the address of a font and returns what to write in its place
 * @param lose - hears the name of a font whose rule cannot be read
 */
export function fontRules(
  page: Document,
  used: Iterable<string>,
  embed: (url: string) => string,
  lose: (family: string) => void,
): string {
  const names = new Set([...used].flatMap((list) => list.split(',')).map(nameOf));
  const loaded = [...page.fonts].filter(({ status, family }) => status === 'loaded' && names.has(nameOf(family)));
  if (loaded.length === 0) return '';
  const rules = [...page.styleSheets, ...page.adoptedStyleSheets].flatMap((sheet) => [
    ...fontFaces(() => sheet.cssRules),
  ]);
  const written = new Set<string>();
  for (const { family, unicodeRange } of loaded) {
    const found = rules.filter(
      ({ style }) =>
        nameOf(style.getPropertyValue('font-family')) === nameOf(family) &&
        rangeOf(style.getPropertyValue('unicode-range')) === rangeOf(unicodeRange),
    );
    for (const { style, parentStyleSheet } of found) {
      // The first file is the one the author prefers, and one is enough.
      const [, url] = /url\(["']?([^"')]+)/.exec(style.getPropertyValue('src')) ?? [];
      if (url === undefined) continue;
      const named = ['font-family', 'font-style', 'font-weight', 'font-stretch', 'unicode-range']
        .map((name) => [name, style.getPropertyValue(name)] as const)
        .filter(([, value]) => value !== '')
        .map(([name, value]) => `${name}:${value};`);
      const file = embed(new URL(url, parentStyleSheet?.href ?? page.baseURI).href);
      written.add(`@font-face{${named.join('')}src:url("${file}")}`);
    }
    if (found.length === 0) lose(family.replaceAll(/["']/g, ''));
  }
  return [...written].join('');
}
