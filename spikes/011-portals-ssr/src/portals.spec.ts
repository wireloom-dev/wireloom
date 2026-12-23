import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DemoEdge, DemoNode, Legend } from './demo';
import { Flow, type EdgeModel, type NodeModel } from './flow';
import { Portal } from './portals';

const node = (id: string): NodeModel => ({ id, label: signal(`node ${id}`), type: DemoNode });
const edge = (id: string): EdgeModel => ({ id, type: DemoEdge });

@Component({
  imports: [Flow, Portal, Legend],
  template: `
    <wl-flow class="a" [nodes]="nodes()" [edges]="edges()">
      @if (extra()) {
        <div *wlPortal="target()" class="extra">extra {{ text() }}</div>
      }
      <demo-legend />
    </wl-flow>
    <wl-flow class="b" [nodes]="other" />
  `,
})
class Host {
  readonly nodes = signal([node('1'), node('2')]);
  readonly edges = signal([edge('e1'), edge('e2')]);
  readonly other = [node('9')];
  readonly extra = signal(false);
  readonly text = signal('one');
  readonly target = signal<'viewport-front' | 'viewport-back'>('viewport-front');
}

async function setup() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const all = (selector: string, flow = 'a') => [...root.querySelectorAll<HTMLElement>(`.${flow} ${selector}`)];
  const owners = (layer: string, item: string) => all(`.${layer} > ${item}`).map((el) => el.dataset['owner']);
  return { fixture, host: fixture.componentInstance, root, all, owners };
}

/** Elements that were both removed and added: what a move looks like to the DOM. */
function watchMoves(root: Node) {
  const records: MutationRecord[] = [];
  const observer = new MutationObserver((batch) => records.push(...batch));
  observer.observe(root, { childList: true, subtree: true });
  return () => {
    records.push(...observer.takeRecords());
    observer.disconnect();
    const removed = new Set(records.flatMap((r) => [...r.removedNodes]));
    return records.flatMap((r) => [...r.addedNodes]).filter((n) => n.nodeType === 1 && removed.has(n));
  };
}

describe('template registry portals', () => {
  it('renders in the target layer, not where declared, in registration order', async () => {
    const { owners, all } = await setup();
    expect(owners('edge-labels', '.edge-label')).toEqual(['e1', 'e2']);
    expect(owners('edge-labels', '.node-label')).toEqual(['1', '2']);
    expect(owners('root', '.toolbar')).toEqual(['1', '2']);
    expect(all('.nodes .toolbar')).toEqual([]);
    expect(all('.edges .edge-label')).toEqual([]);
  });

  it('orders static portals of a view, then those in its blocks, then child views', async () => {
    @Component({
      imports: [Flow, Legend, Portal],
      template: `<wl-flow>
        @if (true) {
          <div *wlPortal="'viewport-front'" class="in-block">block</div>
        }
        <div *wlPortal="'viewport-front'" class="static">static</div>
        <demo-legend />
      </wl-flow>`,
    })
    class Ordering {}
    const fixture = TestBed.createComponent(Ordering);
    await fixture.whenStable();
    const layer = (fixture.nativeElement as HTMLElement).querySelectorAll('.viewport-front > *');
    // `legend` registers after the outlet has rendered once, and is appended.
    expect([...layer].map((el) => el.className)).toEqual(['static', 'in-block', 'legend']);
  });

  it('gives portal content the node and edge context of the declaring place', async () => {
    const { all } = await setup();
    expect(all('.root demo-node-badge').map((el) => el.textContent?.trim())).toEqual([
      'badge 1 node 1',
      'badge 2 node 2',
    ]);
    expect(all('.edge-labels demo-edge-badge').map((el) => el.textContent?.trim())).toEqual(['badge e1', 'badge e2']);
  });

  it('creates HTML elements for labels declared by an SVG edge', async () => {
    const { all } = await setup();
    expect(all('.edge-label').map((el) => el.namespaceURI)).toEqual([
      'http://www.w3.org/1999/xhtml',
      'http://www.w3.org/1999/xhtml',
    ]);
  });

  it('scopes the registry to the flow', async () => {
    const { owners, all } = await setup();
    expect(all('.root .toolbar', 'b').map((el) => el.dataset['owner'])).toEqual(['9']);
    expect(owners('root', '.toolbar')).not.toContain('9');
  });

  it('appends a late portal and moves no element', async () => {
    const { host, fixture, root, owners, all } = await setup();
    const before = all('.root > .toolbar');
    const moved = watchMoves(root);
    host.nodes.update((nodes) => [node('0'), ...nodes]);
    host.extra.set(true);
    await fixture.whenStable();
    // Node 0 is first in the node layer and last in the portal layer.
    expect(owners('root', '.toolbar')).toEqual(['1', '2', '0']);
    expect(all('.root > .toolbar').slice(0, 2)).toEqual(before);
    expect(all('.viewport-front > *').map((el) => el.className)).toEqual(['legend', 'extra']);
    expect(moved()).toEqual([]);
  });

  it('removes content with its declaring view and keeps the others', async () => {
    const { host, fixture, owners, all } = await setup();
    const second = all('.root > .toolbar')[1];
    host.nodes.update((nodes) => nodes.slice(1));
    host.edges.set([]);
    await fixture.whenStable();
    expect(owners('root', '.toolbar')).toEqual(['2']);
    expect(owners('edge-labels', '.node-label')).toEqual(['2']);
    expect(all('.edge-label')).toEqual([]);
    expect(all('.root > .toolbar')[0]).toBe(second);
  });

  it('updates content from the declaring component and from its events', async () => {
    const { host, fixture, all } = await setup();
    host.extra.set(true);
    await fixture.whenStable();
    host.text.set('two');
    all('.root button')[0]?.click();
    await fixture.whenStable();
    expect(all('.extra')[0]?.textContent).toContain('extra two');
    expect(all('.root button').map((b) => b.textContent?.trim())).toEqual(['1 clicked 1', '2 clicked 0']);
  });

  it('follows a change of target with new elements in the new layer', async () => {
    const { host, fixture, all } = await setup();
    host.extra.set(true);
    await fixture.whenStable();
    host.target.set('viewport-back');
    await fixture.whenStable();
    expect(all('.viewport-back > .extra')).toHaveLength(1);
    expect(all('.viewport-front > .extra')).toEqual([]);
  });
});
