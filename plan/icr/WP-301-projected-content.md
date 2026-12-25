# WP-301: a page with content in a portal does not hydrate

Status: done
Requested by: agent-301 on 2026-12-24
Blocks: US-301-02 and US-301-03 for toolbars, edge labels and viewport portals; US-311-01, US-311-02

## Need

Every page with content between the tags of `<wl-node-toolbar>`, `<wl-edge-toolbar>`, `<wl-edge-label>`,
`<wl-edge-label-renderer>` or `<wl-viewport-portal>` fails to hydrate when it comes from a real server. The error is
`NG0502`, "unable to locate a node using the path …" (in a development build it is hidden behind "Expecting instance
of DOM Element", because Angular fails while it reports it). Then the page either stays as the server sent it and nothing works, or a
part of it is thrown away and built again.

The cause is in Angular 22.3. Content that is rendered somewhere else than where it was projected is found again by a
path from `<body>`, for example `body.firstChild.nextSibling×3.firstChild`. `prepareForHydration` in
`@angular/platform-server` first writes these paths and then changes the children of `<body>` in front of the
application: with an event to replay it adds a second script behind `#ng-event-dispatch-contract`, without one it
removes the first. Either way each path is wrong by one. Our unit tests do not see it, because only
`@angular/build` puts that script into `index.html`.

## Smallest change that would work

`packages/primitives/src/lib/flow/wl-flow.ts`, in the constructor. On the server the script goes behind the
application, where neither step changes a path:

```ts
const { body } = element.ownerDocument;
const script = isPlatformServer(inject(PLATFORM_ID)) && body.querySelector('#ng-event-dispatch-contract');
if (script) body.appendChild(script);
```

Tried and reverted: `/portals`, `/plain-portal`, `/headless-components`, `/measured-toolbar`, the deferred portals and
`tests/generic/node-toolbar/general` hydrate without a finding, and the tests of the primitives and of the kit pass.
The rule against moving DOM nodes is about nodes that are hydrated; this one is not, and it needs a written reason for
the linter. The price: events are recorded from the end of the HTML on, and no longer while it is still arriving.

It is also worth a report to Angular. That is for the owner to send.

## Alternatives considered

- Document it. An application can do the same in its server configuration, in a `provideEnvironmentInitializer`;
  `apps/ssr-fixture/src/app/app.config.server.ts` does for `?scripts=last`. But everybody who uses a toolbar would have
  to know.
- A template (`<ng-template>`) instead of projected content in these components: no path from `<body>` is needed then,
  but it is another API than upstream's.

## Meanwhile

`e2e/ssr/known-findings.ts` has the error for each of these pages. The tests of what a portal does after hydration use
`?scripts=last`.

## Outcome

Accepted 2026-12-24, in `WlPortal` and not in `WlFlow`, so a page without a portal records events from the start of its HTML. It works for server-rendered and prerendered pages and for a flow in a `@defer (hydrate on viewport)`. `hydration.browser.spec.ts` of the kit puts the script into the document. The report for Angular is `docs/architecture/angular-issue-projected-content.md`; it was not sent.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/portal/wl-portal.spec.ts`.
