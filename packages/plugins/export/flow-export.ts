/**
 * What a picture can show besides the nodes and the edges:
 *
 * - `pattern`: what fills the flow behind the diagram, such as `<wl-background>`.
 * - `handles`: the handles of the nodes.
 * - `selection`: the look of selected nodes and edges, the frame around them and the controls to resize them.
 * - `panels`: the panels, the controls and the toolbars, in a picture of the visible part.
 * - `minimap`: the minimap, in a picture of the visible part.
 */
export type PicturePart = 'pattern' | 'handles' | 'selection' | 'panels' | 'minimap';

/** What a picture shows and how. */
export interface PictureOptions {
  /**
   * The whole diagram in its original size, or what the flow shows now, in the size it has now.
   *
   * @default 'diagram'
   */
  readonly area?: 'diagram' | 'visible';
  /**
   * The space around the whole diagram in pixels. A picture of the visible part has none.
   *
   * @default 20
   */
  readonly padding?: number;
  /** A CSS colour behind the diagram, instead of the one of the flow, which may be transparent. */
  readonly background?: string;
  /**
   * What to show besides nodes and edges.
   *
   * @default ['pattern', 'handles']
   */
  readonly include?: readonly PicturePart[];
  /** Leaves out the elements it returns `false` for, with all that is in them. */
  readonly filter?: (element: Element) => boolean;
}

/** What a PNG file shows and how. */
export interface PngOptions extends PictureOptions {
  /**
   * How many pixels of the file there are for one pixel of the flow: 2 for print, 0.2 for a thumbnail.
   *
   * @default the ratio of the screen
   */
  readonly pixelRatio?: number;
}

/** Something a picture does not show, or shows in another way than the flow. */
export interface PictureProblem {
  /**
   * What it is about: a `node` or an `edge` that is not on the page, an `image` or a `font` that could not be
   * loaded, or `content` that has no copy, such as an `iframe`.
   */
  readonly kind: 'node' | 'edge' | 'image' | 'font' | 'content';
  /** The id, the address or the name. */
  readonly name: string;
}

/** A picture of a flow. */
export interface FlowPicture {
  /** The file, of the type `image/svg+xml` or `image/png`. */
  readonly blob: Blob;
  /** The width of the picture in CSS pixels. A PNG file has `pixelRatio` times as many. */
  readonly width: number;
  /** The height of the picture in CSS pixels. */
  readonly height: number;
  /** What is missing. Empty for a complete picture. */
  readonly problems: readonly PictureProblem[];
}

/** Makes pictures of one flow. */
export interface FlowExport {
  /**
   * Makes an SVG file. It has the HTML of the nodes in a `foreignObject`, so browsers show it, and most other
   * programs do not.
   *
   * @param options - what to show
   * @returns the picture; rejected on the server and when there is nothing to show
   */
  toSvg(options?: PictureOptions): Promise<FlowPicture>;
  /**
   * Makes a PNG file.
   *
   * @param options - what to show, and in how many pixels
   * @returns the picture; rejected on the server, when there is nothing to show, and when it is too large for the
   *   browser
   */
  toPng(options?: PngOptions): Promise<FlowPicture>;
}
