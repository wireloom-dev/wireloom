# WP-414: the kit without style attributes, for a strict Content-Security-Policy

Status: done
Requested by: agent-414 on 2026-12-24
Blocks: nothing

## Need
A page with `style-src 'self'` and no `'unsafe-inline'` refuses a `style` attribute. Angular writes a static `style="..."` of a template, and `host: { style: '...' }`, as an attribute, so the browser drops it. It allows `[style.display]="'block'"`, which is set through the DOM. A nonce does not help: it is for `<style>` elements only.

`e2e/examples/elements.spec.ts`, "without its last part, the style attributes of the kit are refused and nothing else", shows it for a page with `<wire-loom>`, background, controls and minimap: `style-src-attr` is the only directive that is violated. It holds for every Angular application with such a policy, not only for the custom element.

## Smallest change that would work
None that is small. The places are in `packages/primitives` (`edge-canvas`, `wl-nodes-selection`, `wl-selection-box`) and `packages/core` (`background`, `control-button`, `edge-toolbar`, `node-resizer`, `node-toolbar`, `a11y-descriptions`, `wireloom.html`, `pane`, `edge-label-renderer`, `edge-label`, `viewport-portal`, `edge-reconnect-anchor`). Each static style becomes style bindings, or a rule in `base.css` where the element has a class of the kit. It adds bytes to `application`, which is close to its budget, so it is a decision and perhaps a package of its own.

## Alternatives considered
Document `style-src-attr 'unsafe-inline'`. It allows style attributes and still refuses `<style>` elements and every script that is not allowed. The guide says this now, and the page is tested with it in three browsers.

## Meanwhile
Documented in `docs/guides/plugins/elements.md`.

## Outcome

Accepted for later, as a note of WP-310 together with WP-312. Until then the guide documents what a policy has to allow.

Done 2026-12-24 in WP-310: rules in the stylesheets of the kit and in `primitives.css`, bindings in the additional components, and `hidden` on the elements that stay empty. `edge-canvas` still has a static style, because another branch changes that directory; it is only on the page with a renderer for the edges, and no test of a strict policy has one. HTML from a server has the places of the nodes in style attributes, whatever the templates say, so such a page needs `style-src-attr` as before.
