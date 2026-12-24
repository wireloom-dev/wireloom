import type { Rect } from '@wireloom/kernel';
import { shapeLooks, type Looks } from './looks';

/*
 * Writes the elements of a flow as the text of an SVG file. Nothing is taken over that could act: no script, no
 * event handler, no link, and no address but the ones of pictures, which are embedded afterwards.
 */

const svg = 'http://www.w3.org/2000/svg';
const xhtml = 'http://www.w3.org/1999/xhtml';

/** What becomes of an element: left out, copied, or stretched to the whole picture. */
export type Treatment = 'skip' | 'copy' | 'backdrop';

/** What a copy needs to know. */
export interface CopyContext {
  /** Collects what the elements look like. */
  readonly looks: Looks;
  /** What becomes of an element. */
  readonly treat: (element: Element) => Treatment;
  /** An element on the page that has the look this one shall have, for as long as it is read. */
  readonly standIn: (element: Element) => Element | undefined;
  /** Takes the address of an image and returns what to write in its place. */
  readonly embed: (url: string) => string;
  /** Hears about content that has no copy. */
  readonly lose: (name: string) => void;
  /** The part of the flow to show, in pixels of its box, when it is not that box. */
  readonly area: Rect | undefined;
  /** What a backdrop has instead of its own look. */
  readonly backdropLook: Readonly<Record<string, string>>;
}

/** Attributes that decide about the layout of an element, or that a form field draws. */
const kept = new Set([
  ...['colspan', 'rowspan', 'span', 'start', 'reversed', 'open', 'dir', 'lang', 'type', 'placeholder', 'value'],
  ...['min', 'max', 'rows', 'cols', 'size', 'label', 'multiple'],
]);
/** What shows nothing, or runs something. */
const silent = new Set(['script', 'style', 'link', 'meta', 'template', 'noscript', 'title', 'source', 'track']);
/** Pages and programs of their own. */
const foreign = new Set(['iframe', 'object', 'embed', 'audio']);

/**
 * A text for an XML file, with the characters it needs itself as numbers.
 *
 * @param text - any text
 */
export const escapeXml = (text: string): string =>
  text.replace(/[&<>"]/g, (character) => `&#${String(character.charCodeAt(0))};`);

const attribute = (name: string, value: string | number): string => ` ${name}="${escapeXml(String(value))}"`;

/** A length in CSS. */
export const px = (value: number): string => `${String(value)}px`;

/**
 * A checkbox or a radio button as an image. Firefox leaves them out of an image, but not what is behind them. The
 * other browsers draw them and not what is behind them.
 */
function tick({ type, checked }: HTMLInputElement, accent: string): string {
  const round = type === 'radio';
  const color = accent === 'auto' ? '#0060df' : accent;
  const frame = `<rect x='.5' y='.5' width='13' height='13' rx='${round ? '7' : '2'}'`;
  const sign = round ? `<circle cx='7' cy='7' r='3.5' fill='${color}'/>` : "<path d='m3.5 7 2.5 2.5 4.5-5'/>";
  const drawn =
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 14' fill='none' stroke='white' stroke-width='2'>" +
    `${frame} stroke='${checked ? color : '#8f8f9d'}' stroke-width='1' fill='${checked && !round ? color : 'white'}'/>` +
    `${checked ? sign : ''}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(drawn)}") 0 0/100% 100%`;
}

/** Copies the elements of one flow. */
export class Copy {
  /** The ids that can be referred to. */
  private readonly ids = new Set<string>();

  constructor(private readonly context: CopyContext) {}

  /**
   * The children of an element.
   *
   * @param element - the element
   * @param look - the element whose children look as these shall look
   * @param space - the namespace they are written in
   */
  children(element: Element, look: Element = element, space: string = xhtml): string {
    let from: readonly Node[] = [...(element.shadowRoot ?? element).childNodes];
    if (element instanceof HTMLSlotElement && element.assignedNodes().length > 0) {
      from = element.assignedNodes({ flatten: true });
    }
    const looks = look === element ? from : [...look.childNodes];
    return from.map((node, index) => this.node(node, looks[index] ?? node, space)).join('');
  }

  /**
   * What the copies and their looks refer to and the flow does not have, such as a marker the application has put
   * somewhere else.
   *
   * @param text - the copies
   * @param page - where to look for it
   */
  referenced(text: string, page: Document): string {
    let found = '';
    for (const [, id = ''] of (this.context.looks.toString() + text).matchAll(/(?:url\(["']?|href=")#([^"')]+)/g)) {
      if (this.ids.has(id)) continue;
      // eslint-disable-next-line wl/no-dom-behaviour -- it follows a reference, as the browser does
      const element = page.getElementById(id);
      if (element) found += this.shape(element, element);
    }
    // What was found may refer to something else.
    return found && found + this.referenced(found, page);
  }

  private node(node: Node, look: Node, space: string): string {
    if (node instanceof Text) return escapeXml(node.data);
    if (!(node instanceof Element) || !(look instanceof Element) || silent.has(node.localName)) return '';
    const treatment = this.context.treat(node);
    if (treatment === 'skip') return '';
    const standIn = look === node ? this.context.standIn(node) : undefined;
    try {
      const seen = standIn ?? look;
      return space === svg && node.localName !== 'svg'
        ? this.shape(node, seen)
        : this.box(node, seen, space, treatment === 'backdrop');
    } finally {
      standIn?.remove();
    }
  }

  private shape(element: Element, look: Element): string {
    const { localName } = element;
    const written = this.shapeAttributes(element) + attribute('class', this.context.looks.ofShape(look));
    const inside = this.children(element, look, localName === 'foreignObject' ? xhtml : svg);
    return `<${localName}${written}>${inside}</${localName}>`;
  }

  private box(element: Element, look: Element, space: string, backdrop = false): string {
    const { looks, backdropLook } = this.context;
    const area = backdrop ? this.context.area : undefined;
    const field = element instanceof HTMLInputElement && /^(checkbox|radio)$/.test(element.type) ? element : undefined;
    const accent = field && looks.accentOf(look);
    const name = looks.ofBox(look, {
      ...(backdrop && backdropLook),
      ...(field && accent !== undefined && { background: tick(field, accent) }),
      ...(area && { left: px(area.x), top: px(area.y), width: px(area.width), height: px(area.height) }),
    });
    if (name === undefined) return '';
    const { localName, namespaceURI } = element;
    const type = attribute('class', name) + (namespaceURI === space ? '' : attribute('xmlns', namespaceURI ?? xhtml));
    const image = this.imageOf(element);
    if (image !== undefined) return `<img${type}${image && attribute('src', this.context.embed(image))}/>`;
    if (foreign.has(localName)) {
      this.context.lose(localName);
      return `<div${type}/>`;
    }
    if (namespaceURI === svg) {
      const written = type + this.shapeAttributes(element, area);
      return `<svg${written}>${area ? this.stretched(element, area) : this.children(element, look, svg)}</svg>`;
    }
    const inside = element instanceof HTMLTextAreaElement ? escapeXml(element.value) : this.inside(element, look, area);
    return `<${localName}${type}${this.boxAttributes(element)}>${inside}</${localName}>`;
  }

  /** What is in a backdrop is stretched with it when it fills it. */
  private inside(element: Element, look: Element, area: Rect | undefined): string {
    if (!area) return this.children(element, look);
    return [...element.children]
      .map((child) => {
        const { width, height } = child.getBoundingClientRect();
        const around = element.getBoundingClientRect();
        const fills = Math.abs(width - around.width) < 1 && Math.abs(height - around.height) < 1;
        return fills ? this.box(child, child, xhtml, true) : this.node(child, child, xhtml);
      })
      .join('');
  }

  /** The shapes of a backdrop. A rectangle as wide and high as the `svg` covers the area it shows now. */
  private stretched(element: Element, area: Rect): string {
    return [...element.children]
      .map((child) => {
        const text = this.node(child, child, svg);
        const relative =
          child instanceof SVGRectElement &&
          [child.width, child.height].every(({ baseVal }) => baseVal.unitType === baseVal.SVG_LENGTHTYPE_PERCENTAGE);
        // The text starts with this element, so these are its own attributes.
        return relative
          ? text.replace(/ (x|y|width|height)="[^"]*"/g, (_, name: keyof Rect) => attribute(name, area[name]))
          : text;
      })
      .join('');
  }

  /** The attributes something in an `svg` is drawn with, and the ones of an `svg`. */
  private shapeAttributes(element: Element, area?: Rect): string {
    let written = area ? attribute('viewBox', [area.x, area.y, area.width, area.height].join(' ')) : '';
    for (const { name, value } of element.attributes) {
      if (/^(xlink:)?href$/.test(name)) {
        if (value.startsWith('#')) written += attribute('href', value);
        else if (element instanceof SVGImageElement) {
          written += attribute('href', this.context.embed(new URL(value, element.baseURI).href));
        }
      } else if (/^(?!on|ng|wl|data-|aria-|class$|style$|role$|tabindex$|viewBox$)[a-z][\w-]*$/i.test(name)) {
        if (!shapeLooks.has(name)) written += attribute(name, value);
      } else if (name === 'viewBox' && !area) written += attribute(name, value);
    }
    if (element.id) this.ids.add(element.id);
    return written;
  }

  /** The attributes and the state something in HTML is drawn with. */
  private boxAttributes(element: Element): string {
    let written = '';
    const field = element instanceof HTMLInputElement ? element : undefined;
    for (const { name, value } of element.attributes) {
      if (kept.has(name) && !(field && name === 'value')) written += attribute(name, value);
    }
    // What is typed and not what the page had written. Of a password only how long it is.
    if (field) written += attribute('value', field.type === 'password' ? '*'.repeat(field.value.length) : field.value);
    if (field?.checked) written += attribute('checked', '');
    if (element instanceof HTMLOptionElement && element.selected) written += attribute('selected', '');
    return written;
  }

  /** The address of what an element shows as an image, empty when there is none. `undefined` for other elements. */
  private imageOf(element: Element): string | undefined {
    if (element instanceof HTMLImageElement) return element.currentSrc;
    if (element instanceof HTMLVideoElement) {
      this.context.lose('video');
      return element.poster;
    }
    if (!(element instanceof HTMLCanvasElement)) return undefined;
    try {
      return element.toDataURL();
    } catch {
      // It has an image of another origin in it, so the browser gives nothing away.
      this.context.lose('canvas');
      return '';
    }
  }
}
