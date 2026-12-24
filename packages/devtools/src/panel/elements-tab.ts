import { Component, ViewEncapsulation, computed, input, output, signal, untracked } from '@angular/core';
import type { FlowRuntime } from '@wireloom/primitives';
import { formatValue } from './format-value';
import { look } from './look';

/** How many rows are in the page at once. A flow may have thousands of nodes. */
const PAGE = 50;

/**
 * The nodes or the edges of a flow: a page of the list, a search, and everything the flow knows about one of them.
 *
 * @internal
 */
@Component({
  selector: 'wl-devtools-elements',
  encapsulation: ViewEncapsulation.None,
  template: `
    <div [style]="look.bar">
      <input
        type="search"
        [style]="look.field"
        [attr.aria-label]="'Search the ' + kind() + 's'"
        placeholder="Id, type or label"
        [value]="search()"
        (input)="find($event)"
      />
      <label
        ><input type="checkbox" [checked]="onlySelected()" (change)="toggleSelected()" /> Selected in the flow</label
      >
    </div>
    <div [style]="look.bar">
      <span [style]="look.muted" role="status">{{ summary() }}</span>
      @if (ids().length > size) {
        <button type="button" [style]="look.button" [disabled]="first() === 0" (click)="turn(-1)">Previous</button>
        <button type="button" [style]="look.button" [disabled]="first() + size >= ids().length" (click)="turn(1)">
          Next
        </button>
      }
    </div>
    <ul [style]="look.list" [attr.aria-label]="kind() + 's'">
      @for (id of rows(); track id) {
        <li [style]="look.item">
          <button
            type="button"
            [style]="id === chosen() ? look.chosenRow : look.row"
            [attr.aria-expanded]="id === chosen()"
            (click)="choose(id)"
          >
            {{ describe(id) }}
          </button>
          @if (id === chosen()) {
            <button type="button" [style]="look.button" (click)="showLog.emit(id)">What changed it</button>
            <pre [style]="look.value">{{ details() }}</pre>
          }
        </li>
      }
    </ul>
  `,
})
export class ElementsTab {
  readonly kind = input.required<'node' | 'edge'>();
  readonly runtime = input.required<FlowRuntime>();
  /** Somebody wants to know what changed an element. */
  readonly showLog = output<string>();

  protected readonly look = look;
  protected readonly size = PAGE;
  protected readonly search = signal('');
  protected readonly onlySelected = signal(false);
  protected readonly chosen = signal<string | null>(null);
  private readonly page = signal(0);

  private readonly state = computed(() => this.runtime()[this.kind() === 'node' ? 'nodes' : 'edges']);
  protected readonly ids = computed(() => {
    const { ids, selectedIds } = this.state();
    const all = this.onlySelected() ? selectedIds() : ids();
    const search = this.search().trim().toLowerCase();
    // Follows the list and not every element in it, or a drag would search all of them for each frame.
    return search ? untracked(() => all.filter((id) => this.isAbout(id, search))) : all;
  });
  /** The first row of the page. The list may have become shorter. */
  protected readonly first = computed(() => {
    const pages = Math.ceil(this.ids().length / PAGE);
    return Math.max(0, Math.min(this.page(), pages - 1)) * PAGE;
  });
  protected readonly rows = computed(() => this.ids().slice(this.first(), this.first() + PAGE));
  protected readonly summary = computed(() => {
    const { length } = this.ids();
    const of = `${String(length)} ${this.kind()}${length === 1 ? '' : 's'}`;
    return length > PAGE ? `${String(this.first() + 1)} to ${String(this.first() + this.rows().length)} of ${of}` : of;
  });
  protected readonly details = computed(() => {
    const id = this.chosen();
    if (id === null) return '';
    const { nodes, edges } = this.runtime();
    return formatValue(
      this.kind() === 'node'
        ? {
            node: nodes.node(id),
            geometry: nodes.geometry(id),
            measured: nodes.measured(id),
            handles: nodes.handles(id),
            children: nodes.children(id),
            edges: edges.connections({ nodeId: id }).map(({ edgeId }) => edgeId),
          }
        : { edge: edges.edge(id), endpoints: edges.endpoints(id), zIndex: edges.zIndex(id) },
    );
  });

  protected find(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.page.set(0);
  }

  protected toggleSelected(): void {
    this.onlySelected.update((only) => !only);
    this.page.set(0);
  }

  protected turn(by: number): void {
    this.page.set(this.first() / PAGE + by);
  }

  protected choose(id: string): void {
    this.chosen.update((chosen) => (chosen === id ? null : id));
  }

  /** One line about a node or an edge. */
  protected describe(id: string): string {
    const { nodes, edges } = this.runtime();
    if (this.kind() === 'node') {
      const node = nodes.node(id);
      return [
        id,
        node?.type ?? 'default',
        node?.parentId !== undefined && `in ${node.parentId}`,
        node?.selected && 'selected',
        node?.hidden && 'hidden',
      ]
        .filter(Boolean)
        .join(' · ');
    }
    const edge = edges.edge(id);
    return [
      id,
      edge?.type ?? 'default',
      `${edge?.source ?? '?'} → ${edge?.target ?? '?'}`,
      edge?.selected && 'selected',
      edge?.hidden && 'hidden',
    ]
      .filter(Boolean)
      .join(' · ');
  }

  private isAbout(id: string, search: string): boolean {
    const { nodes, edges } = this.runtime();
    const element = this.kind() === 'node' ? nodes.node(id) : edges.edge(id);
    const data: Readonly<Record<string, unknown>> | undefined = element?.data;
    const label = (element && 'label' in element ? element.label : undefined) ?? data?.['label'];
    return [id, element?.type, label].some(
      (text) => typeof text === 'string' && text.slice(0, 1000).toLowerCase().includes(search),
    );
  }
}
