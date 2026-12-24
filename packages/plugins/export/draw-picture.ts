import { boxToRect, type Rect } from '@wireloom/kernel';
import type { FlowPart, FlowPartKind, FlowRuntime } from '@wireloom/primitives';
import { Copy, escapeXml, px, type Treatment } from './copy';
import type { PictureOptions, PicturePart, PictureProblem } from './flow-export';
import { fontRules } from './fonts';
import { boundsOf, layerAround, placeOf } from './layer';
import { Looks } from './looks';
import { Resources } from './resources';

/** An SVG file as a text. */
export interface Drawing {
  readonly text: string;
  readonly width: number;
  readonly height: number;
  readonly problems: readonly PictureProblem[];
}

/** The parts of a flow the application can leave out. */
const partOf: Partial<Record<FlowPartKind, PicturePart>> = {
  handle: 'handles',
  'nodes-selection': 'selection',
  'resize-control': 'selection',
  panel: 'panels',
  minimap: 'minimap',
};

/** The parts that belong to the screen and not to the diagram. */
const ofScreen: ReadonlySet<PicturePart> = new Set(['panels', 'minimap']);

/** What a frame around the copy must not have from the element of the flow. */
const frameLook = {
  ...{ display: 'block', position: 'relative', inset: '0', margin: '0', float: 'none', transform: 'none' },
  ...{ 'min-width': '0', 'max-width': 'none', 'min-height': '0', 'max-height': 'none', 'box-sizing': 'border-box' },
  ...{ border: '0', 'border-radius': '0', 'box-shadow': 'none', outline: '0', padding: '0', overflow: 'hidden' },
};

/**
 * Writes the elements of a flow as an SVG file. The flow stays as it is. Only the browser knows how an element
 * looks, so for as long as this function reads, and before anything is painted, there is an empty element beside the
 * flow, and a copy beside a selected node or edge.
 *
 * @param root - the element of the flow
 * @param runtime - its services
 * @param view - the window
 * @param options - what to show
 */
export async function drawPicture(
  root: HTMLElement,
  runtime: FlowRuntime,
  view: Window,
  { area = 'diagram', padding = 20, background, include = ['pattern', 'handles'], filter }: PictureOptions,
): Promise<Drawing> {
  const { nodes, edges, elements } = runtime;
  const page = root.ownerDocument;
  const problems = new Map<string, PictureProblem>();
  const lose = (kind: PictureProblem['kind'], name: string): void => {
    problems.set(`${kind} ${name}`, { kind, name });
  };
  const resources = new Resources();
  const embed =
    (kind: 'image' | 'font') =>
    (url: string): string =>
      resources.take(url, () => {
        lose(kind, url);
      });

  const box = root.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) throw new Error('There is nothing to export: the flow is not displayed.');

  const shown = nodes.ids().filter((id) => elements.elementOf('node', id));
  const layer = layerAround(root, shown[0] === undefined ? null : elements.elementOf('node', shown[0]), view);
  if (area === 'diagram') {
    if (!layer) throw new Error('There is nothing to export: no node of the flow is on the page.');
    const hidden = new Set(nodes.hiddenIds());
    for (const id of nodes.ids()) {
      if (!hidden.has(id) && !(elements.elementOf('node', id) && nodes.measured(id))) lose('node', id);
    }
    for (const id of edges.ids()) {
      const isDrawn = elements.elementOf('edge', id) !== null || edges.edge(id)?.hidden;
      if (!isDrawn && edges.endpoints(id)) lose('edge', id);
    }
  }

  const partAt = (element: Element): FlowPart => elements.resolve([element], root).part;
  const fills = (element: Element): boolean => {
    const { width, height } = element.getBoundingClientRect();
    return Math.abs(width - box.width) < 1 && Math.abs(height - box.height) < 1;
  };
  const has = (part: PicturePart): boolean => include.includes(part) && (area === 'visible' || !ofScreen.has(part));
  const treat = (element: Element): Treatment => {
    if (filter?.(element) === false) return 'skip';
    const at = partAt(element);
    if (at.kind === 'reconnect-anchor') return 'skip';
    const part = at.kind === 'custom' && at.name.endsWith('-toolbar') ? 'panels' : partOf[at.kind];
    if (part) return has(part) ? 'copy' : 'skip';
    const isBeside =
      layer && element.parentElement?.contains(layer) && !layer.contains(element) && !element.contains(layer);
    if (!isBeside) return 'copy';
    // What fills the flow is behind the diagram, and the rest is a tool above it.
    if (fills(element)) return has('pattern') ? 'backdrop' : 'skip';
    return has('panels') ? 'copy' : 'skip';
  };

  /** A selected element as it is without the selection. */
  const standIn = (element: Element): Element | undefined => {
    const at = partAt(element);
    if (has('selection') || (at.kind !== 'node' && at.kind !== 'edge')) return undefined;
    if (!(at.kind === 'node' ? nodes.node(at.id) : edges.edge(at.id))?.selected) return undefined;
    const copy = element.cloneNode(true) as Element;
    copy.classList.remove('selected');
    // The copy of a radio button would take the choice away from the one of the flow.
    // eslint-disable-next-line wl/no-dom-behaviour -- it looks at the copy, not at the flow
    for (const field of copy.querySelectorAll('[name]')) field.removeAttribute('name');
    element.after(copy);
    return copy;
  };

  let [width, height] = [root.clientWidth, root.clientHeight];
  let frame: Rect | undefined;
  let place = '';
  if (layer && area === 'diagram') {
    const { x, y, zoom } = placeOf(root, layer, view);
    const bounds = boundsOf(
      layer,
      (zoom * box.width) / root.offsetWidth,
      shown.flatMap((id) => nodes.geometry(id) ?? []).map((node) => boxToRect(node.bounds)),
      (element) => partAt(element).kind === 'node' || treat(element) === 'skip' || fills(element),
    );
    const [left, top] = [Math.floor(bounds.x - padding), Math.floor(bounds.y - padding)];
    width = Math.ceil(bounds.x + bounds.width + padding) - left;
    height = Math.ceil(bounds.y + bounds.height + padding) - top;
    frame = { x: x + left * zoom, y: y + top * zoom, width: width * zoom, height: height * zoom };
    place =
      ` style="position:absolute;left:0;top:0;width:${px(root.clientWidth)};height:${px(root.clientHeight)};` +
      `transform-origin:0 0;transform:scale(${String(1 / zoom)}) translate(${px(-frame.x)},${px(-frame.y)})"`;
  }

  const plain = root.cloneNode(false) as HTMLElement;
  // Without a box, or the browser would say how large it is, and not that nothing is said about it.
  plain.style.cssText = 'all: initial !important; display: none !important';
  root.after(plain);
  let text: string;
  try {
    const looks = new Looks(view, plain);
    const copy = new Copy({
      ...{ looks, treat, standIn, embed: embed('image'), area: frame },
      lose: (name) => {
        lose('content', name);
      },
      backdropLook: background === undefined ? {} : { background: 'none' },
    });
    const look = looks.ofBox(root, {
      ...frameLook,
      ...{ width: px(width), height: px(height) },
      ...(background !== undefined && { background }),
    });
    const content =
      `<foreignObject width="${String(width)}" height="${String(height)}">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" class="${look ?? ''}">` +
      `<div${place}>${copy.children(root)}</div></div></foreignObject>`;
    const referenced = copy.referenced(content, page);
    const css =
      fontRules(page, looks.fonts, embed('font'), (family) => {
        lose('font', family);
      }) + looks.sheet(page.URL, embed('image'));
    text =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" ` +
      `viewBox="0 0 ${String(width)} ${String(height)}"><style>${escapeXml(css)}</style>` +
      `<defs>${referenced}</defs>${content}</svg>`;
  } finally {
    plain.remove();
  }
  text = await resources.fill(text);
  return { text, width, height, problems: [...problems.values()] };
}
