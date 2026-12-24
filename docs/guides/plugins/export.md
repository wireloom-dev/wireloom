# Pictures: PNG and SVG

`wlExport` on the flow makes a picture of it: the whole diagram, or the part that is visible now. The browser does it, and nothing is sent anywhere.

::sample plugins/export/editor.ts

::example export-picture

In the template, `#export="wlExport"` gives you the same two methods. `wlExport` goes on the flow itself, also inside `<wl-flow-provider>`.

## What you get

`toPng()` and `toSvg()` return a promise with the `blob`, its `width` and `height` in CSS pixels, and `problems`: what the picture does not show. An empty list means that nothing is missing. The same goes to `(flowError)`, and in development to the console.

| Option | Does | Default |
|---|---|---|
| `area` | `'diagram'`: everything, in its original size. `'visible'`: what the flow shows now, at the zoom it has now. | `'diagram'` |
| `padding` | The space around the whole diagram, in pixels. | `20` |
| `background` | A CSS colour behind the diagram. | that of the flow, which may be transparent |
| `include` | What to show besides nodes and edges, see below. | `['pattern', 'handles']` |
| `filter` | Gets each element. With `false` it is left out, with all that is in it. | |
| `pixelRatio` | PNG only: how many pixels for one of the flow. `2` for print, `0.2` for a thumbnail. | that of the screen |

| Part | Is |
|---|---|
| `pattern` | what fills the flow behind the diagram, such as `<wl-background>` |
| `handles` | the handles of the nodes |
| `selection` | the look of what is selected, the frame around it and the controls to resize |
| `panels` | panels, controls and toolbars, with `area: 'visible'` only |
| `minimap` | the minimap, with `area: 'visible'` only |

The flow stays as it is: nothing moves, and the selection stays. A selected node is drawn without the class `selected`, and in front of the others as on the screen. If your own node draws its selection from the input `selected`, it is drawn selected; clear the selection first.

With `onlyRenderVisibleElements` most of the diagram is not on the page. For a picture of the whole diagram, all of it is rendered for a moment, which takes time for thousands of nodes. What has not appeared after two seconds is in `problems`.

## PNG or SVG

**Give away a PNG.** Every program can show it.

**An SVG is for browsers.** Your nodes are HTML, and an SVG can only hold HTML in a `foreignObject`. Browsers draw that; Inkscape, Illustrator, Word and most viewers show the edges and no nodes. The text in it stays text, and it is sharp at every size. Show it with `<img>`. It has no script in it, no link and no event handler of your page.

A PNG has `pixelRatio` times the pixels of the diagram on each side. Browsers have a limit, often around 16,000 pixels on a side and less on phones. Beyond it the promise is rejected, and a smaller `pixelRatio` helps.

## What the browser does not let into a picture

A picture loads nothing, so images and web fonts are fetched and written into it.

| In your nodes | In the picture |
|---|---|
| An image of your own origin, `data:` and `blob:` | is there |
| An image of **another origin** | is there only if its server allows it with `Access-Control-Allow-Origin`. Otherwise its place is empty, and it is in `problems`. |
| A web font from `@font-face` in your styles | is there |
| A web font whose style sheet comes from **another origin**, such as Google Fonts, or that a script has added | is replaced by the next font in `font-family`, and is in `problems`. With `crossorigin="anonymous"` on the `<link>` it is there. |
| A `<canvas>` | is there as an image, unless it shows an image of another origin |
| A `<video>` | shows its poster, and is in `problems` |
| An `<iframe>`, `<object>` or `<embed>` | is empty, and is in `problems` |
| What is scrolled | starts at the top |
| An animation | stands still |

A strict `Content-Security-Policy` needs `img-src data:` for a PNG, and `connect-src` for the images and fonts.

The browsers differ a little:

- **Chromium** draws the picture as it draws the page.
- **WebKit** does so as well, but puts text on whole CSS pixels. On a screen with a higher resolution it can be half a pixel lower than in the flow.
- **Firefox** does not use its own look for form fields inside a picture: a text field has a plain border, a slider is a plain handle, and a checkbox is drawn by us. Fields you have styled with `appearance: none` look the same.
- **WebKit** begins to read the images in a picture only when it draws it. So a PNG with images is drawn a few times, which takes about 0.1 s longer.

## On a server

There is no `toPng()` on the server, because nothing there can lay out HTML. Let your Angular server render a page with the flow and take a picture of that page with a browser. This is the recipe, which our tests run:

1. Make a route that shows nothing but the flow. Give the flow a `width` and `height`, and each node its size and its `handles`: then the HTML of the server has the nodes and the edges in it. See [Server rendering](/guides/ssr-and-hydration).
2. Run this on the server. It needs Playwright and its Chromium (`npx playwright install chromium`).

::sample plugins/export/on-the-server.ts

The scripts of the page have to run, because the text of an edge label is hidden until the browser has measured it. If no edge has a `label`, you can add `javaScriptEnabled: false` to `newContext()` and leave out the waiting.

If the size of your nodes depends on their content, the edges come after the nodes. Then wait for the last edge as well: `await flow.locator('[data-id="my-edge"]').waitFor({ state: 'attached' })`.

**Never take the address from a request.** The browser on your server would open whatever somebody asks for, also in your own network. Build it from an id.
