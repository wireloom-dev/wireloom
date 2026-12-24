import { fontRules } from './fonts';

const sheet = (css: string): CSSStyleSheet => {
  const made = new CSSStyleSheet();
  made.replaceSync(css);
  return made;
};
const closed = {
  get cssRules(): CSSRuleList {
    throw new DOMException('of another origin', 'SecurityError');
  },
} as CSSStyleSheet;

/** A page with these fonts loaded. */
const pageWith = (fonts: Partial<FontFace>[], styleSheets: CSSStyleSheet[], adopted: CSSStyleSheet[] = []) =>
  ({
    baseURI: 'https://app.test/page/',
    fonts: fonts.map((font) => ({ status: 'loaded', unicodeRange: 'U+0-10FFFF', ...font })),
    styleSheets,
    adoptedStyleSheets: adopted,
  }) as unknown as Document;

const rulesOf = (page: Document, used: string[]) => {
  const lost: string[] = [];
  const css = fontRules(
    page,
    used,
    (url) => `<${url}>`,
    (family) => lost.push(family),
  );
  return { css, lost };
};

const latin = `@font-face { font-family: "My Font"; font-weight: 700; unicode-range: U+0000-00FF; src: url(a.woff2) format("woff2"), url(a.ttf); }`;
const greek = `@font-face { font-family: "My Font"; font-weight: 700; unicode-range: U+0370-03FF; src: url(b.woff2); }`;

describe('fontRules', () => {
  it('writes the rules of the fonts that are loaded and used, each with one file', () => {
    const page = pageWith(
      [{ family: 'My Font', unicodeRange: 'U+0-FF' }, { family: 'Other' }, { family: 'Late', status: 'unloaded' }],
      [closed, sheet(`@media all { ${latin} ${greek} }`)],
    );
    const { css, lost } = rulesOf(page, ['"My Font", Late, sans-serif']);
    expect(css).toContain('src:url("<https://app.test/page/a.woff2>")');
    expect(css).toContain('font-weight:700;');
    expect(css.match(/@font-face/g)).toHaveLength(1);
    expect(lost).toEqual([]);
  });

  it('finds them in sheets a script has added, and needs no file for a font of the system', () => {
    const local = sheet('@font-face { font-family: Local; src: local("Arial"); }');
    const page = pageWith(
      [{ family: '"My Font"', unicodeRange: 'U+370-3FF' }, { family: 'Local' }],
      [],
      [sheet(greek), local],
    );
    const { css, lost } = rulesOf(page, ['My Font', 'local']);
    expect(css).toContain('b.woff2');
    expect(css).not.toContain('Local');
    expect(lost).toEqual([]);
  });

  it('names those whose rule cannot be read', () => {
    const page = pageWith([{ family: '"Of Another Origin"' }], [closed]);
    expect(rulesOf(page, ['"Of Another Origin"'])).toEqual({ css: '', lost: ['Of Another Origin'] });
    expect(rulesOf(pageWith([], [closed]), ['Arial'])).toEqual({ css: '', lost: [] });
  });
});
