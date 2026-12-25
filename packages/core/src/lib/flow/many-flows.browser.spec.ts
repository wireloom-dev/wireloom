// A page that makes many flows at once, as a page of documentation with small diagrams does.
import { ApplicationRef, Component, ErrorHandler, ViewEncapsulation, signal, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Edge, Node } from '@wireloom/kernel';
import { provideWireloomTesting } from '@wireloom/primitives/testing';
import { gridNodes } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from './wireloom';

const nodesOf = (): Node[] => gridNodes(2);
const edges: Edge[] = [{ id: 'ab', source: 'n0', target: 'n1' }];

/** Every flow has arrays of its own. The flows of a pair write into each other, so no write may be put on another. */
@Component({
  selector: 'app-root',
  imports: [Wireloom],
  template: `
    @for (flow of flows(); track $index) {
      <div style="width: 300px; height: 200px">
        <wire-loom [(nodes)]="flow.nodes" [edges]="edges" (nodesChange)="mark($index)" />
      </div>
    }
  `,
  styleUrl: '../../../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  protected readonly edges = edges;
  readonly flows = signal<{ readonly nodes: ReturnType<typeof signal<Node[]>> }[]>([]);
  readonly marked: number[] = [];

  /** The first flow that is told changes the other one of its pair, whose sizes are not written yet. */
  mark(index: number): void {
    const other = index % 2 === 0 ? index + 1 : index - 1;
    if (this.marked.includes(index) || this.marked.includes(other)) return;
    this.marked.push(other);
    this.flows()[other]?.nodes.update((nodes) => nodes.map((node) => ({ ...node, data: { marked: true } })));
  }
}

const errors: unknown[] = [];
beforeEach(() => {
  errors.length = 0;
});

async function open(count: number, providers: Provider[] = []) {
  TestBed.configureTestingModule({
    providers: [
      { provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } },
      ...providers,
    ],
  });
  const fixture = TestBed.createComponent(Page);
  const page = fixture.componentInstance;
  page.flows.set(Array.from({ length: count }, () => ({ nodes: signal(nodesOf()) })));
  await fixture.whenStable();
  return { page, fixture };
}

/** What each flow has given back to the application. */
const isMeasured = ({ flows }: Page): boolean =>
  flows().every(({ nodes }) => nodes().every(({ measured }) => (measured?.width ?? 0) > 0));

describe.each([1, 8, 20, 100])('%i flows made at once', (count) => {
  it('start with sizes the browser measures, and lose no write of the application', async () => {
    const { page } = await open(count);
    await vi.waitFor(() => {
      expect(isMeasured(page)).toBe(true);
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(errors).toEqual([]);
    const marked = page.flows().filter(({ nodes }) => nodes().every(({ data }) => data['marked']));
    expect(marked).toHaveLength(Math.floor(count / 2));
  });

  it('start with sizes that are known at once', async () => {
    const { page } = await open(count, [
      provideWireloomTesting({ nodeSize: { width: 100, height: 40 }, containerSize: { width: 300, height: 200 } }),
    ]);
    expect(errors).toEqual([]);
    expect(isMeasured(page)).toBe(true);
  });
});
