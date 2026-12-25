import { Component, ViewEncapsulation, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideWireloom } from '@wireloom/core';
import { FlowHarness } from '@wireloom/primitives/testing';
import { A2uiFlow } from './a2ui-flow';

@Component({
  imports: [A2uiFlow],
  template: `
    <div style="width: 600px">
      <wl-a2ui-flow [nodes]="nodes()" [edges]="edges()" [content]="card" />
      <ng-template #card let-id
        ><div style="width: 300px" [style.height.px]="height()">{{ id }}</div></ng-template
      >
    </div>
  `,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly nodes = signal<unknown>({ a: { slot: 'card' }, b: { slot: 'card' }, c: { slot: 'card' } });
  readonly edges = signal<unknown>({ ab: { source: 'a', target: 'b' }, ac: { source: 'a', target: 'c' } });
  readonly height = signal(50);
}

async function open() {
  TestBed.configureTestingModule({ providers: [provideWireloom()] });
  const fixture = TestBed.createComponent(Page);
  document.body.append(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const flow = FlowHarness.find(fixture);
  const box = (id: string) => {
    const element = root.querySelector(`.angular-flow__node[data-id="${id}"]`);
    if (!element) throw new Error(`no node ${id}`);
    return element.getBoundingClientRect();
  };
  const area = () => root.querySelector('wire-loom')?.getBoundingClientRect() ?? new DOMRect();
  return { page: fixture.componentInstance, flow, box, area };
}

const isApart = (a: DOMRect, b: DOMRect): boolean =>
  a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

describe('in a browser', () => {
  it('lays out by the sizes the browser has measured, and again when a node has grown', async () => {
    const { page, box, area } = await open();
    const isTidy = (): boolean =>
      isApart(box('a'), box('b')) &&
      isApart(box('a'), box('c')) &&
      isApart(box('b'), box('c')) &&
      ['a', 'b', 'c'].every((id) => box(id).left >= area().left && box(id).bottom <= area().bottom + 1);
    await expect.poll(isTidy).toBe(true);
    expect(area().height).toBe(400);
    // As a card does whose parts come one after the other.
    page.height.set(260);
    await expect.poll(() => box('a').height / box('a').width > 0.8 && isTidy()).toBe(true);
  });

  it('brings a new node into view, until the user looks somewhere', async () => {
    const { page, flow, box, area } = await open();
    await expect.poll(() => box('c').bottom <= area().bottom).toBe(true);
    page.nodes.update((nodes) => ({ ...(nodes as object), d: { label: 'Late' } }));
    page.edges.update((edges) => ({ ...(edges as object), cd: { source: 'c', target: 'd' } }));
    await flow.settle();
    await expect.poll(() => box('d').bottom <= area().bottom + 1).toBe(true);

    await flow.pan({ x: 40, y: 0 });
    const viewport = flow.viewport();
    page.nodes.update((nodes) => ({ ...(nodes as object), e: { label: 'Later' } }));
    await flow.settle();
    await expect.poll(() => box('e').width > 0).toBe(true);
    expect(flow.viewport()).toEqual(viewport);
  });
});
