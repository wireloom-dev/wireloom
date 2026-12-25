import { Component, ViewEncapsulation, input, type ApplicationRef, type Signal } from '@angular/core';
import { Handle, Panel, Wireloom, type NodeTypes } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { MiniMap } from '@wireloom/core/minimap';
import { NodeResizer } from '@wireloom/core/node-resizer';
import { NodeToolbar } from '@wireloom/core/node-toolbar';
import { Inside, Page, colorsOf, open, read } from './export-page.test-d';
import { WlExport, type PictureOptions } from './public-api';

/** A node of the application with everything a picture has to do something about. */
@Component({
  imports: [Handle],
  template: `
    <wl-handle type="source" position="right" />
    <p class="text" title="secret" data-secret="secret" onclick="alert(1)">Fish &amp; "chips" &lt;3</p>
    <a href="https://example.com/secret">a link</a>
    <input class="typed" value="before" />
    <input class="password" type="password" value="12345" />
    <input class="ticked" type="checkbox" checked />
    <input class="styled" type="checkbox" style="appearance: none" />
    <input class="choice" type="radio" name="choice" checked />
    <textarea>before</textarea>
    <select>
      <option>one</option>
      <option class="two">two</option>
    </select>
    <canvas width="4" height="4"></canvas>
    <video width="10" height="10"></video>
    <iframe width="10" height="10" title="A page"></iframe>
    <span class="shadow">in the slot</span>
    <i style="display: none">hidden</i>
    <svg width="20" height="20">
      <circle cx="5" cy="5" r="4" fill="rgb(1, 2, 3)" />
      <g style="display: none" />
    </svg>
  `,
  styles: `
    .text::before {
      content: 'before the text';
      color: rgb(9, 8, 7);
    }
  `,
  encapsulation: ViewEncapsulation.None,
})
class Rich {
  readonly data = input.required<Record<string, unknown>>();
}

@Component({
  imports: [NodeResizer, NodeToolbar],
  template: `<wl-node-resizer /><wl-node-toolbar [isVisible]="true"><b class="tool">tool</b></wl-node-toolbar
    >resized`,
  encapsulation: ViewEncapsulation.None,
})
class Resized {}

@Component({
  selector: 'app-root',
  imports: [Background, Inside, MiniMap, Panel, WlExport, Wireloom],
  template: `<wire-loom
    wlExport
    style="width: 600px; height: 400px"
    [nodeTypes]="nodeTypes"
    [onlyRenderVisibleElements]="onlyVisible()"
    [(nodes)]="nodes"
    [(edges)]="edges"
  >
    <wl-background />
    <wl-minimap />
    <wl-panel position="top-left"><b>panel</b></wl-panel>
    <app-inside />
  </wire-loom>`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class OnFlow extends Page {
  override readonly nodeTypes: NodeTypes = { rich: Rich, resized: Resized };
}

let app: ApplicationRef | undefined;
const start = async (...input: Parameters<typeof open<OnFlow>>) => {
  const opened = await open(...input);
  ({ app } = opened);
  return opened;
};

beforeEach(() => {
  // What is missing in a picture is told in the console in development.
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  app?.destroy();
  app = undefined;
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const rich = (page: OnFlow) => {
  page.nodes.set([{ id: 'r', type: 'rich', position: { x: 0, y: 0 }, data: {} }]);
  page.edges.set([]);
};

describe('the area', () => {
  it('is the whole diagram in its original size, wherever the viewport is', async () => {
    const { export: made, runtime, settle } = await start(OnFlow);
    void runtime.viewport.setViewport({ x: -900, y: 77, zoom: 0.5 });
    await settle();
    const picture = await made.toSvg();
    // From (10, 20) to (310, 160), and 20 pixels on each side.
    expect([picture.width, picture.height]).toEqual([340, 180]);
    expect(picture.blob.type).toBe('image/svg+xml');
    expect(picture.problems).toEqual([]);
    const { words } = await read(picture);
    expect(words.replaceAll(' ', '')).toBe('AB');
    expect(await made.toSvg({ padding: 0 })).toMatchObject({ width: 300, height: 140 });
  });

  it('counts labels and lines that are beside the nodes', async () => {
    const { export: made, page, settle } = await start(OnFlow);
    page.edges.set([{ id: 'loop', source: 'b', target: 'a', label: 'back' }]);
    await settle();
    // It leaves `b` at the bottom and comes to `a` from above.
    const { height } = await made.toSvg({ padding: 0 });
    expect(height).toBeGreaterThan(140);
  });

  it('is what the flow shows, in its size', async () => {
    const { export: made, runtime, settle } = await start(OnFlow);
    void runtime.viewport.setViewport({ x: 100, y: 0, zoom: 2 });
    await settle();
    const picture = await made.toPng({ area: 'visible', pixelRatio: 1, background: 'rgb(0, 128, 0)' });
    // The node `a` begins at 100 + 2 * 10, 2 * 20 and is white inside.
    const { size, colors } = await colorsOf(picture, [110, 60], [140, 60]);
    expect(size).toEqual([600, 400]);
    expect(colors).toEqual(['0,128,0,255', '255,255,255,255']);
  });
});

describe('the parts', () => {
  const all = ['pattern', 'handles', 'selection', 'panels', 'minimap'] as const;
  const parts = (picture: Awaited<ReturnType<typeof read>>) => ({
    pattern: picture.svg.querySelector('pattern') !== null,
    panel: picture.words.includes('panel'),
    minimap: picture.svg.querySelectorAll('svg > path').length > 0,
    tool: picture.words.includes('tool'),
  });

  it('are the pattern and the handles, unless others are asked for', async () => {
    const { export: made, page, settle } = await start(OnFlow);
    page.nodes.update((nodes) => [...nodes, { id: 'c', type: 'resized', position: { x: 0, y: 200 }, data: {} }]);
    await settle();
    const nothing = { panel: false, minimap: false, tool: false };
    expect(parts(await read(await made.toSvg()))).toEqual({ pattern: true, ...nothing });
    expect(parts(await read(await made.toSvg({ include: [] })))).toEqual({ pattern: false, ...nothing });
    // They are on the screen and not in the diagram.
    expect(parts(await read(await made.toSvg({ include: all })))).toEqual({ pattern: true, ...nothing });
    const visible = parts(await read(await made.toSvg({ include: all, area: 'visible' })));
    expect(visible).toEqual({ pattern: true, panel: true, minimap: true, tool: true });
    const count = async (include: (typeof all)[number][]) =>
      (await read(await made.toSvg({ include }))).svg.querySelectorAll('*').length;
    // Two handles at each of two nodes, and the controls of the resizer.
    expect((await count(['handles'])) - (await count([]))).toBe(4);
    expect((await count(['selection'])) - (await count([]))).toBeGreaterThanOrEqual(8);
  });

  it('can be chosen one by one', async () => {
    const { export: made } = await start(OnFlow);
    const { words } = await read(await made.toSvg({ filter: (element) => !element.classList.contains('mine') }));
    expect(words.trim()).toBe('A');
  });

  it('are without the look of the selection, which stays in the flow', async () => {
    const { export: made, page, root, settle } = await start(OnFlow);
    // What is selected is in front of the others, on the screen and in the picture.
    const textOf = async (options?: PictureOptions) =>
      (await (await made.toSvg(options)).blob.text()).replaceAll(/z-index:\d+/g, 'z-index');
    const plain = await textOf();
    page.nodes.update((nodes) => nodes.map((node) => ({ ...node, selected: true })));
    page.edges.update((edges) => edges.map((edge) => ({ ...edge, selected: true })));
    await settle();
    const before = root.outerHTML;
    expect(await textOf()).toBe(plain);
    expect(await textOf({ include: ['pattern', 'handles', 'selection'] })).not.toBe(plain);
    expect(root.outerHTML).toBe(before);
    expect(root.nextElementSibling).toBeNull();
  });
});

describe('the background', () => {
  it('is that of the flow, or the one that is asked for', async () => {
    const { export: made, root } = await start(OnFlow);
    const corner = async (background?: string) =>
      (await colorsOf(await made.toPng({ pixelRatio: 1, include: [], ...(background && { background }) }), [2, 2]))
        .colors;
    expect(await corner('rgb(10, 20, 30)')).toEqual(['10,20,30,255']);
    root.style.background = 'transparent';
    expect(await corner()).toEqual(['0,0,0,0']);
    root.style.background = 'rgb(200, 0, 0)';
    expect(await corner()).toEqual(['200,0,0,255']);
  });
});

describe('the copy', () => {
  it('has what the user sees, and nothing that could act or tell more', async () => {
    const { export: made, root } = await start(OnFlow, rich);
    const get = <Name extends keyof HTMLElementTagNameMap>(name: Name, more = ''): HTMLElementTagNameMap[Name] => {
      const found = root.querySelector<HTMLElementTagNameMap[Name]>(`${name}${more}`);
      if (!found) throw new Error(`No ${name}.`);
      return found;
    };
    get('input', '.typed').value = 'after <&>';
    get('textarea').value = 'after too';
    get('option', '.two').selected = true;
    get('span', '.shadow').attachShadow({ mode: 'open' }).innerHTML = '<em>from the shadow, <slot></slot></em>';
    const picture = await made.toSvg();
    const { text, svg, words } = await read(picture);

    expect(words).toContain('Fish & "chips" <3');
    expect(words).toContain('after too');
    expect(words).toContain('from the shadow, in the slot');
    expect(words).not.toContain('hidden');
    expect(text).toContain('before the text');
    const inputs = [...svg.querySelectorAll('input')].map((field) => field.getAttribute('value'));
    expect(inputs).toEqual(['after <&>', '*****', 'on', 'on', 'on']);
    expect([...svg.querySelectorAll('input')].map((field) => field.hasAttribute('checked'))).toEqual([
      ...[false, false, true, false, true],
    ]);
    expect([...svg.querySelectorAll('option')].map((option) => option.hasAttribute('selected'))).toEqual([false, true]);
    expect(svg.querySelector('circle')?.getAttribute('r')).toBe('4');
    expect(svg.querySelectorAll('img[src^="data:image/png"]')).toHaveLength(1);

    for (const word of ['secret', 'onclick', 'href', '12345', '<script', 'before<']) expect(text).not.toContain(word);
    expect(picture.problems).toEqual([
      { kind: 'content', name: 'video' },
      { kind: 'content', name: 'iframe' },
    ]);
    // The choice is still made: a second radio button with its name would have taken it away.
    expect(get('input', '.choice').checked).toBe(true);
  });

  it('draws the ticks for a browser that leaves them out', async () => {
    const { export: made, page, root, settle } = await start(OnFlow, rich);
    page.nodes.update((nodes) => nodes.map((node) => ({ ...node, selected: true })));
    await settle();
    root.querySelector<HTMLElement>('.ticked')?.style.setProperty('accent-color', 'rgb(1, 1, 1)');
    const { text } = await read(await made.toSvg());
    expect(text).toContain(encodeURIComponent("fill='rgb(1, 1, 1)'"));
    expect(text).toContain(encodeURIComponent('<circle'));
    // Two that are native, and not the one the page has styled.
    expect(text.match(/data:image\/svg\+xml/g)).toHaveLength(2);
    expect(root.querySelector<HTMLInputElement>('.choice')?.checked).toBe(true);
  });

  it('takes along what a line refers to outside of the flow', async () => {
    const { export: made, page, settle } = await start(OnFlow);
    const outside = document.createElement('div');
    outside.innerHTML = `<svg width="0" height="0"><defs>
      <linearGradient id="shine"><stop offset="0" stop-color="rgb(4, 5, 6)" /></linearGradient>
      <marker id="own-arrow" markerWidth="9"><path d="M0 0h9" fill="url(#shine)" /></marker>
    </defs></svg>`;
    document.body.append(outside);
    page.edges.update((edges) => edges.map((edge) => ({ ...edge, markerEnd: 'own-arrow' })));
    await settle();
    const { svg, text } = await read(await made.toSvg());
    expect(svg.querySelector('defs > marker#own-arrow > path')).not.toBeNull();
    expect(svg.querySelector('defs > linearGradient#shine > stop')).not.toBeNull();
    expect(text).toContain('rgb(4, 5, 6)');
  });
});

describe('images', () => {
  const pixel = (color: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 40;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No canvas.');
    context.fillStyle = color;
    context.fillRect(0, 0, 40, 40);
    return canvas.toDataURL();
  };
  const withImages = async (sources: string[]) => {
    const opened = await start(OnFlow);
    const node = opened.root.querySelector('.mine');
    for (const [index, src] of sources.entries()) {
      const image = new Image();
      image.style.cssText = `position: absolute; left: ${String(index * 40)}px; top: 0; width: 40px; height: 40px`;
      image.src = src;
      node?.append(image);
      await image.decode();
    }
    return opened;
  };

  it('are written into the picture, each once, and into a PNG as well', async () => {
    const url = URL.createObjectURL(await (await fetch(pixel('rgb(0, 0, 200)'))).blob());
    const { export: made, root } = await withImages([url, url, pixel('rgb(0, 90, 0)')]);
    root.querySelector<HTMLElement>('.angular-flow__node')?.style.setProperty('background-image', `url("${url}")`);
    const fetched = vi.spyOn(window, 'fetch');
    const picture = await made.toPng({ pixelRatio: 1, padding: 0 });
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(picture.problems).toEqual([]);
    // `b` begins at (200, 100) in the picture, and `a` at (0, 0).
    const { colors } = await colorsOf(picture, [220, 110], [260, 110], [290, 110], [20, 10]);
    expect(colors).toEqual(['0,0,200,255', '0,0,200,255', '0,90,0,255', '0,0,200,255']);
    const { text } = await read(await made.toSvg());
    expect(text).not.toContain('blob:');
  });

  it('are at the same place when the browser draws the shadows of an enlarged picture wrongly', async () => {
    const { export: made } = await withImages([pixel('rgb(0, 0, 200)')]);
    const plain = await made.toPng({ pixelRatio: 2, padding: 0 });
    // What WebKit answers when it is asked for the end of a shadow.
    const asked = vi
      .spyOn(CanvasRenderingContext2D.prototype, 'getImageData')
      .mockReturnValueOnce(new ImageData(new Uint8ClampedArray([0, 0, 0, 255]), 1, 1));
    const enlarged = await made.toPng({ pixelRatio: 2, padding: 0 });
    asked.mockRestore();
    const points = [
      [440, 220],
      [404, 270],
      [20, 60],
      [300, 20],
    ] as const;
    const { colors } = await colorsOf(enlarged, ...points);
    expect(colors[0]).toBe('0,0,200,255');
    expect(colors).toEqual((await colorsOf(plain, ...points)).colors);
    expect([enlarged.width, enlarged.height]).toEqual([plain.width, plain.height]);
  });

  it('that cannot be read are left out and named, also to the flow', async () => {
    const url = URL.createObjectURL(await (await fetch(pixel('rgb(0, 0, 200)'))).blob());
    const { export: made, runtime } = await withImages([url]);
    const heard: string[] = [];
    runtime.events.on('flowError', ({ message }) => heard.push(message));
    vi.spyOn(window, 'fetch').mockRejectedValueOnce(new TypeError('CORS'));
    const picture = await made.toSvg();
    expect(picture.problems).toEqual([{ kind: 'image', name: url }]);
    expect(heard).toEqual([`A picture is without image "${url}".`]);
    await read(picture);
    vi.spyOn(window, 'fetch').mockResolvedValueOnce(new Response('', { status: 404 }));
    expect((await made.toSvg()).problems).toHaveLength(1);
    expect((await made.toSvg()).problems).toEqual([]);
  });

  it('of another origin in a canvas cannot be read', async () => {
    const { export: made, root } = await start(OnFlow, rich);
    const canvas = root.querySelector('canvas');
    if (!canvas) throw new Error('No canvas.');
    vi.spyOn(canvas, 'toDataURL').mockImplementation(() => {
      throw new DOMException('tainted', 'SecurityError');
    });
    const { problems } = await made.toSvg();
    expect(problems).toContainEqual({ kind: 'content', name: 'canvas' });
  });
});

describe('with onlyRenderVisibleElements', () => {
  const far = (page: OnFlow) => {
    page.onlyVisible.set(true);
    page.nodes.update((nodes) => [...nodes, { id: 'far', position: { x: 5000, y: 0 }, data: { label: 'Far' } }]);
    page.edges.update((edges) => [...edges, { id: 'to-far', source: 'b', target: 'far' }]);
  };

  it('the whole diagram is in the picture, and the flow goes on with a part of it', async () => {
    const { export: made, root, runtime, settle } = await start(OnFlow, far);
    expect(root.textContent).not.toContain('Far');
    runtime.options.setInteractivity({ nodesDraggable: false });
    const [first, second] = await Promise.all([made.toSvg(), made.toSvg({ padding: 5 })]);
    for (const picture of [first, second]) {
      expect(picture.problems).toEqual([]);
      expect((await read(picture)).words).toContain('Far');
      expect(picture.width).toBeGreaterThan(5000);
    }
    await settle();
    expect(root.textContent).not.toContain('Far');
    expect(runtime.options.get('nodesDraggable')()).toBe(false);
    // The visible part needs no more than what is there.
    expect((await read(await made.toSvg({ area: 'visible' }))).words).not.toContain('Far');
  });

  it('what does not come is named', async () => {
    const { export: made, runtime } = await start(OnFlow, far);
    const elementOf = vi.spyOn(runtime.elements, 'elementOf').mockImplementation(() => null);
    const wait = vi.spyOn(runtime.clock, 'timeout').mockImplementation((callback) => {
      queueMicrotask(() => {
        callback(0);
      });
      return () => undefined;
    });
    await expect(made.toSvg()).rejects.toThrow('no node of the flow is on the page');
    expect(wait).toHaveBeenCalledTimes(120);
    elementOf.mockImplementation((kind, id) =>
      kind === 'node' && id !== 'far' ? document.querySelector(`[data-id="${id}"]`) : null,
    );
    const { problems } = await made.toSvg();
    expect(problems).toEqual([
      { kind: 'node', name: 'far' },
      { kind: 'edge', name: 'ab' },
      { kind: 'edge', name: 'to-far' },
    ]);
  });
});

describe('with nodes that a renderer leaves without an element', () => {
  const only = (ids: Signal<readonly string[]>) => ids().filter((id) => id === 'a');
  const began = async (prepare?: (page: OnFlow) => void) => {
    const opened = await start(OnFlow, prepare);
    const { nodeFilter } = opened.runtime.spatial;
    nodeFilter.set(only);
    await opened.settle();
    const nodes = () => opened.root.querySelectorAll('.angular-flow__node').length;
    expect(nodes()).toBe(1);
    return { ...opened, nodeFilter, nodes };
  };

  it('all of them are in the picture, also in two at once, and then they go again', async () => {
    const { export: made, nodeFilter, nodes, settle } = await began();
    // The second begins when the first is about to end, and ends later.
    const first = made.toSvg();
    const second = first.then(() => made.toSvg());
    const third = made.toPng({ pixelRatio: 1 });
    for (const picture of [await first, await second]) {
      expect(picture.problems).toEqual([]);
      expect((await read(picture)).words).toContain('B');
    }
    expect((await third).problems).toEqual([]);
    expect(nodeFilter()).toBe(only);
    await settle();
    expect(nodes()).toBe(1);
  });

  it('it goes together with onlyRenderVisibleElements', async () => {
    const {
      export: made,
      nodeFilter,
      runtime,
      settle,
      nodes,
    } = await began((page) => {
      page.onlyVisible.set(true);
      page.nodes.update((all) => [...all, { id: 'far', position: { x: 5000, y: 0 }, data: { label: 'Far' } }]);
    });
    const picture = await made.toSvg();
    expect(picture.problems).toEqual([]);
    expect((await read(picture)).words).toContain('Far');
    expect(nodeFilter()).toBe(only);
    expect(runtime.options.get('onlyRenderVisibleElements')()).toBe(true);
    await settle();
    expect(nodes()).toBe(1);
  });

  it('a picture of what the flow shows leaves them out', async () => {
    const { export: made, nodeFilter } = await began();
    const set = vi.spyOn(nodeFilter, 'set');
    expect((await read(await made.toSvg({ area: 'visible' }))).words).not.toContain('B');
    expect(set).not.toHaveBeenCalled();
  });

  it('they go again when the picture cannot be made', async () => {
    const { export: made, nodeFilter, root, runtime, settle } = await began();
    root.style.display = 'none';
    await expect(made.toSvg()).rejects.toThrow('not displayed');
    expect(nodeFilter()).toBe(only);
    root.style.display = '';
    await settle();
    // While it waits for the nodes, and while another one is made.
    const other = made.toSvg();
    vi.spyOn(runtime.elements, 'elementOf').mockImplementationOnce(() => {
      throw new Error('broken');
    });
    await expect(made.toSvg()).rejects.toThrow('broken');
    expect(nodeFilter()).not.toBe(only);
    expect((await other).problems).toEqual([]);
    expect(nodeFilter()).toBe(only);
  });
});

describe('a picture that cannot be made', () => {
  it('is rejected with the reason', async () => {
    const { export: made, page, root, settle } = await start(OnFlow);
    await expect(made.toPng({ pixelRatio: 1000 })).rejects.toThrow('340000 by 180000 pixels');
    root.style.display = 'none';
    await expect(made.toSvg()).rejects.toThrow('not displayed');
    root.style.display = '';
    page.nodes.set([]);
    await settle();
    await expect(made.toSvg()).rejects.toThrow('no node');
    // The empty flow is something to show.
    expect(await made.toSvg({ area: 'visible' })).toMatchObject({ width: 600, height: 400 });
  });

  it('is rejected when the flow is gone', async () => {
    const { export: made, app: opened } = await start(OnFlow);
    opened.destroy();
    app = undefined;
    await expect(made.toSvg()).rejects.toThrow('The flow has no wlExport');
    await expect(made.toPng()).rejects.toThrow('The flow has no wlExport');
  });

  it('names the policy of the page when it is that', async () => {
    const { export: made } = await start(OnFlow);
    vi.spyOn(window, 'encodeURIComponent').mockReturnValue('no picture');
    await expect(made.toPng()).rejects.toThrow('img-src data:');
  });
});
