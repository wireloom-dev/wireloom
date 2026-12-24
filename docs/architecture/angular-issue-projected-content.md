# Angular: projected content that is rendered elsewhere does not hydrate

A report for Angular, without this library. **Not sent.** That is for the owner to do. Seen in Angular 22.3.4 and `@angular/build` 22.3.2.

## What happens

Content is projected into a component that keeps its `<ng-content>` in a template, and the template is rendered in another place. The page fails to hydrate when it comes from a server of the Angular CLI: `NG0502`, "unable to locate a node using the path …". A development build prints "Expecting instance of DOM Element" instead, because Angular fails while it builds that message. The page stays without a working application, or a part of it is made anew.

## Reproduction

An application from `ng new --ssr`, with `provideClientHydration()` and this component:

```ts
@Component({ selector: 'app-dialog', template: '<ng-template #content><ng-content /></ng-template>' })
export class Dialog {
  readonly content = viewChild.required<TemplateRef<unknown>>('content');
}

@Component({
  selector: 'app-root',
  imports: [Dialog, NgTemplateOutlet],
  template: `
    <main><ng-container [ngTemplateOutlet]="dialog.content()" /></main>
    <app-dialog #dialog><p>projected</p></app-dialog>
    <button type="button" (click)="clicks.set(clicks() + 1)">Clicked {{ clicks() }}</button>
  `,
})
export class App {
  protected readonly clicks = signal(0);
}
```

Expected: the page hydrates. Actual: the error above. It was run in a unit test, with `renderApplication()` and the document that `@angular/build` makes, whose body starts with `<script id="ng-event-dispatch-contract">`:

| Body of the document | Result |
| --- | --- |
| The script, and an event to replay | Fails |
| The script, and `withNoIncrementalHydration()`, so no replay | Fails |
| No script | Hydrates |
| The script moved behind `<app-root>` during the render | Hydrates |

## Cause

`prepareForHydration()` in `@angular/platform-server` does two things in this order:

1. `annotateForHydration()` writes for each node that is not where it was projected a path from `<body>`, here `bfn2f2`: the first child, two siblings on, its first child, and so on.
2. With an event to replay, `insertEventRecordScript()` adds a second script behind the first. Without one, `removeEventDispatchScript()` removes the first.

Both change the children of `<body>` in front of the application after the paths were written, so each path is wrong by one. A test that calls `renderApplication()` with a document of its own does not see it, because only `@angular/build` puts the script there.

## Possible fixes

- Take both steps in the other order. The events to replay are known only after the annotation, so the second script would have to be there from the start and be filled or left empty.
- Put the second script behind the application, and leave the first one where it is, empty, when there is nothing to replay.
- Write the paths from the root element of the application and not from `<body>`.

## What the library does meanwhile

On the server `*wlPortal` moves the script behind the application, so only a page with a portal is concerned. The price: events are recorded from the end of the HTML on, and not while it is still arriving. The reproduction for the library is `packages/core/src/lib/portals/hydration.browser.spec.ts`. When Angular is fixed, remove the block from `packages/primitives/src/lib/portal/wl-portal.ts`; that spec tells whether it is still needed.
