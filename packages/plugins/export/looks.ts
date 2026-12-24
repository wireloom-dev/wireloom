/*
 * How an element looks, written down as CSS. Every element of a picture starts from the initial values of CSS, so
 * only what differs from them is written, and elements that look the same share a class.
 */

/** What a still picture has no use for, and the logical twins of properties that are written anyway. */
const useless =
  /^(--|-moz-|animation|transition|timeline|view-t|scroll|overscroll|cursor|caret|pointer-ev|touch|user-s|-webkit-(user|tap)|will-ch|contain|content-v|interactivity|page|break|orphans|widows|(max-|min-)?(block|inline)-size|border-(start|end))|-(block|inline)(-|$)/;

/** What the look of something inside an `svg` is made of. Where it is stays in its attributes. */
const ofShapes = [
  ...['color', 'opacity', 'fill', 'fill-opacity', 'fill-rule', 'clip-rule', 'stroke', 'stroke-opacity', 'stroke-width'],
  ...['stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'paint-order'],
  ...['marker-start', 'marker-mid', 'marker-end', 'stop-color', 'stop-opacity', 'visibility', 'display', 'transform'],
  ...['transform-origin', 'transform-box', 'filter', 'clip-path', 'mask', 'mix-blend-mode', 'vector-effect'],
  ...['font-family', 'font-size', 'font-style', 'font-weight', 'font-stretch', 'letter-spacing', 'word-spacing'],
  ...['text-anchor', 'dominant-baseline', 'alignment-baseline', 'white-space', 'text-rendering', 'shape-rendering'],
];

/** The attributes the class of a shape stands for. `transform` stays: not every browser has it in the style. */
export const shapeLooks: ReadonlySet<string> = new Set(ofShapes.filter((name) => !name.startsWith('transform')));

/** Stands for the class of a rule inside its text. */
const self = '\u0001';

/** Declarations that replace what an element has on the page. */
export type OwnLook = Readonly<Record<string, string>>;

/** Collects the looks of elements in the classes of one style sheet. */
export class Looks {
  private readonly classes = new Map<string, string>();
  private readonly initial: ReadonlyMap<string, string>;
  private readonly black: string | undefined;
  /** The names of all fonts, as they are written in the styles. */
  readonly fonts = new Set<string>();

  /**
   * @param view - the window of the elements
   * @param plain - an element of the page with `all: initial` and without a box
   */
  constructor(
    private readonly view: Window,
    plain: Element,
  ) {
    const style = view.getComputedStyle(plain);
    const names = Array.from(style).filter((name) => !useless.test(name));
    const initial = new Map(names.map((name) => [name, style.getPropertyValue(name)]));
    initial.set('display', 'inline');
    // Browsers write the middle in different ways when there is no box, so it is always written.
    for (const name of ['transform-origin', 'perspective-origin']) initial.set(name, '');
    this.initial = initial;
    this.black = initial.get('color');
  }

  /**
   * The class of an element.
   *
   * @param element - as it is on the page
   * @param own - what to replace
   * @returns the class, `undefined` for an element that is not displayed
   */
  ofBox(element: Element, own: OwnLook = {}): string | undefined {
    const style = this.view.getComputedStyle(element);
    if (style.display === 'none') return undefined;
    let rule = this.box(style);
    for (const [name, value] of Object.entries(own)) rule += `${name}:${value};`;
    for (const part of ['::before', '::after']) {
      const pseudo = this.view.getComputedStyle(element, part);
      if (!/^(none|normal|)$/.test(pseudo.content)) rule += `}.${self}${part}{${this.box(pseudo)}`;
    }
    return this.classOf(rule);
  }

  /**
   * The colour the browser draws a form field with, `undefined` when the page draws it.
   *
   * @param field - as it is on the page
   */
  accentOf(field: Element): string | undefined {
    const { appearance, accentColor } = this.view.getComputedStyle(field);
    return appearance === 'none' ? undefined : accentColor;
  }

  /**
   * The class of something inside an `svg`.
   *
   * @param element - as it is on the page
   */
  ofShape(element: Element): string {
    const style = this.view.getComputedStyle(element);
    const above = element.parentElement && this.view.getComputedStyle(element.parentElement);
    let rule = '';
    for (const name of ofShapes) {
      const value = style.getPropertyValue(name);
      // It may be inherited, so the initial value has to be said below a parent with another one.
      if (value !== '' && (value !== this.initial.get(name) || value !== above?.getPropertyValue(name))) {
        rule += `${name}:${value};`;
      }
    }
    this.fonts.add(style.fontFamily);
    return this.classOf(rule);
  }

  /**
   * The style sheet with the images in it.
   *
   * @param address - the address of the page, which a browser may put in front of a reference into it
   * @param embed - takes the address of an image and returns what to write in its place
   */
  sheet(address: string, embed: (url: string) => string): string {
    const [here = ''] = address.split('#');
    return this.toString().replace(/url\("([^"]*)"\)/g, (_, url: string) => {
      const target = url.startsWith(here + '#') ? url.slice(here.length) : url;
      return `url("${target.startsWith('#') ? target : embed(target)}")`;
    });
  }

  /** The style sheet as the page has it. */
  toString(): string {
    return Array.from(this.classes, ([rule, name]) => `.${name}{${rule.replaceAll(self, name)}}`).join('');
  }

  private classOf(rule: string): string {
    let name = this.classes.get(rule);
    if (name === undefined) {
      name = `s${String(this.classes.size)}`;
      this.classes.set(rule, name);
    }
    return name;
  }

  private box(style: CSSStyleDeclaration): string {
    let rule = 'all:initial;';
    const colored = style.color !== this.black;
    for (const [name, initial] of this.initial) {
      const value = style.getPropertyValue(name);
      const written =
        value !== initial ||
        // The initial value of many colours is the colour of the text.
        (colored && value === this.black) ||
        // A line without a style has no width, so one with a style has to say that it has none.
        (name.endsWith('-width') && this.differs(style, name.replace(/width$/, 'style')));
      if (written) rule += `${name}:${value};`;
    }
    this.fonts.add(style.fontFamily);
    return rule;
  }

  private differs(style: CSSStyleDeclaration, name: string): boolean {
    return this.initial.has(name) && style.getPropertyValue(name) !== this.initial.get(name);
  }
}
