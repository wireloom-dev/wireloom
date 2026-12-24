import { Component, Directive, ViewEncapsulation, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowProvider, Wireloom, type CommittedTransaction, type Edge, type Node } from '@wireloom/core';
import { injectFlowEvent } from '@wireloom/primitives';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { Doc, Map as YMap, applyUpdate, encodeStateAsUpdate, encodeStateVector } from 'yjs';
import { CollabPresence, WlCollab, injectCollab, type CollabAwareness, type CollabUser } from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

/** The diagram every page starts with: `a` joined to `b`, and `child` inside `group`. */
export const startNodes = (): Node[] => [
  { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } },
  { id: 'b', position: { x: 300, y: 0 }, data: { label: 'B' } },
  { id: 'group', position: { x: 0, y: 200 }, width: 300, height: 200, data: {} },
  { id: 'child', parentId: 'group', extent: 'parent', position: { x: 20, y: 60 }, data: {} },
];
export const startEdges = (): Edge[] => [{ id: 'ab', source: 'a', target: 'b', data: { weight: 1 } }];

@Component({ selector: 'app-inside', template: '', encapsulation: ViewEncapsulation.None })
export class Inside {
  readonly collab = injectCollab();
  /** What the flow has committed from its first render on, without the sizes the browser has found out. */
  readonly steps: CommittedTransaction[] = [];

  constructor() {
    injectFlowEvent('transaction', (step) => {
      if (step.meta.label !== 'measure') this.steps.push(step);
    });
  }
}

@Directive()
export abstract class Page {
  readonly nodes = signal<Node[]>(startNodes());
  readonly edges = signal<Edge[]>(startEdges());
  readonly doc = signal<Doc | YMap<unknown> | undefined>(new Doc());
  readonly seed = signal(true);
  readonly awareness = signal<CollabAwareness | undefined>(undefined);
  readonly user = signal<CollabUser | undefined>(undefined);
  readonly shown = signal(true);
  readonly errors: string[] = [];
}

@Component({
  imports: [CollabPresence, Inside, WlCollab, Wireloom],
  template: `@if (shown()) {
    <wire-loom
      keyScope="element"
      [wlCollab]="doc()"
      [collabSeed]="seed()"
      [collabAwareness]="awareness()"
      [collabUser]="user()"
      [(nodes)]="nodes"
      [(edges)]="edges"
      (flowError)="errors.push($event.message)"
      ><wl-collab-presence /><app-inside
    /></wire-loom>
  }`,
  encapsulation: ViewEncapsulation.None,
})
export class OnFlow extends Page {}

@Component({
  imports: [FlowProvider, Inside, WlCollab, Wireloom],
  template: `<wl-flow-provider [wlCollab]="doc()"
    ><app-inside /><wire-loom [(nodes)]="nodes" [(edges)]="edges"
  /></wl-flow-provider>`,
  encapsulation: ViewEncapsulation.None,
})
export class OnProvider extends Page {}

@Component({
  imports: [Inside, WlCollab, Wireloom],
  template: `<wire-loom [wlCollab]="doc()" [defaultNodes]="initial" [defaultEdges]="edges()"
    ><app-inside
  /></wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
export class WithDefault extends Page {
  readonly initial = startNodes();
}

@Component({
  imports: [Inside, WlCollab, Wireloom],
  template: `<wire-loom
    #collab="wlCollab"
    controlled
    [wlCollab]="doc()"
    [nodes]="nodes()"
    [edges]="edges()"
    (nodeChanges)="nodes.set($event.applyTo(nodes())); after(collab)"
    (edgeChanges)="edges.set($event.applyTo(edges())); after(collab)"
    ><app-inside
  /></wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
export class Controlled extends Page {
  /** As the guide says: what the application has applied is shared by it too. */
  after(collab: WlCollab): void {
    collab.publish();
  }
}

/** One client: a page with a flow, its document, and what the flow has committed. */
export async function open<T extends Page>(
  type: Type<T>,
  prepare: (page: T) => void = () => undefined,
  providers: Provider[] = [],
) {
  // More than one client can be in a test.
  if (!clients) TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  clients = true;
  const fixture = TestBed.createComponent(type);
  const page = fixture.componentInstance;
  prepare(page);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const inside = fixture.debugElement.query(({ componentInstance }) => componentInstance instanceof Inside);
  const { collab, steps } = inside.componentInstance as Inside;
  const doc = docOf(page);
  return {
    page,
    fixture,
    flow,
    steps,
    collab,
    doc,
    map: doc.getMap<unknown>('wireloom'),
    root: fixture.nativeElement as HTMLElement,
    /** What the flow has, without what belongs to this client alone. */
    diagram: () => diagramOf(flow),
  };
}
export type Client = Awaited<ReturnType<typeof open<Page>>>;
let clients = false;
/** The next test begins with none. */
export const noClients = (): void => {
  clients = false;
};

function docOf(page: Page): Doc {
  const target = page.doc();
  const doc = target instanceof YMap ? target.doc : target;
  return doc ?? new Doc();
}

const own = new Set(['selected', 'dragging', 'resizing', 'measured']);
const shared = <Element extends object>(element: Element): Element =>
  Object.fromEntries(
    Object.entries(element).filter(([name, value]) => !own.has(name) && value !== undefined),
  ) as Element;

export const diagramOf = ({ runtime: { nodes, edges } }: FlowHarness) => ({
  nodes: nodes.list().map(shared),
  edges: edges.list().map(shared),
});

/** Connects documents. Every update arrives at once, and what each has already is exchanged first. */
export function connect(...docs: readonly Doc[]): () => void {
  const network = {};
  const stops = docs.flatMap((from) =>
    docs.flatMap((to) => {
      if (from === to) return [];
      applyUpdate(to, encodeStateAsUpdate(from, encodeStateVector(to)), network);
      const send = (update: Uint8Array): void => {
        applyUpdate(to, update, network);
      };
      from.on('update', send);
      return [
        () => {
          from.off('update', send);
        },
      ];
    }),
  );
  return () => {
    for (const stop of stops) stop();
  };
}

/** An element of a document as plain data. */
export const inDoc = (map: YMap<unknown>, key: string): unknown => {
  const value = map.get(key);
  return value instanceof YMap ? value.toJSON() : value;
};
