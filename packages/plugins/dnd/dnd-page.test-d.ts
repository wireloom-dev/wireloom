import { Component, Directive, ViewEncapsulation, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowProvider, Wireloom, type CommittedTransaction, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { WlDropZone, WlNodeSource, type NodeSourceItem } from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

@Directive()
export abstract class Page {
  readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } }]);
  readonly edges = signal<Edge[]>([]);
  readonly item = signal<string | NodeSourceItem>({ type: 'default', data: { label: 'New' } });
  readonly types = signal<readonly string[] | undefined>(undefined);
  readonly disabled = signal(false);
  readonly announcement = signal('Added');
  readonly snap = signal(false);
  readonly origin = signal<[number, number]>([0, 0]);
  readonly controlled = signal(false);
  readonly shown = signal(true);
  readonly source = signal(true);
  readonly changes: unknown[] = [];
}

@Component({
  imports: [WlDropZone, WlNodeSource, Wireloom],
  template: `@if (source()) {
      <button type="button" class="source" [wlNodeSource]="item()">Task</button>
    }
    <div class="other" wlNodeSource="input" role="menuitem" tabindex="-1">Input</div>
    <div class="outside">Outside</div>
    @if (shown()) {
      <wire-loom
        wlDropZone
        [dropZoneTypes]="types()"
        [dropZoneDisabled]="disabled()"
        [dropZoneAnnouncement]="announcement()"
        [snapToGrid]="snap()"
        [snapGrid]="[15, 15]"
        [nodeOrigin]="origin()"
        [controlled]="controlled()"
        [(nodes)]="nodes"
        [(edges)]="edges"
        (nodeChanges)="changes.push($event)"
      />
    }`,
  encapsulation: ViewEncapsulation.None,
})
export class OnFlow extends Page {}

/** The zone is an element around the flow, and there is a second flow with a zone of its own. */
@Component({
  imports: [FlowProvider, WlDropZone, WlNodeSource, Wireloom],
  template: `<button type="button" class="source" [wlNodeSource]="item()">Task</button>
    <button type="button" class="second" wlNodeSource="input" [nodeSourceTarget]="second">Second</button>
    <ng-template #preview let-item let-over="over"
      ><b class="mine">{{ item.type }} {{ over }}</b></ng-template
    >
    <button type="button" class="shown" wlNodeSource="input" [nodeSourcePreview]="preview">Shown</button>
    <wl-flow-provider>
      <div class="zone" wlDropZone>
        <span class="beside">beside</span>
        <wire-loom id="first" [(nodes)]="nodes">
          <button type="button" class="inside" wlNodeSource="output">Inside</button>
        </wire-loom>
      </div>
    </wl-flow-provider>
    <wire-loom id="second" wlDropZone #second="wlDropZone" [(nodes)]="others" />`,
  encapsulation: ViewEncapsulation.None,
})
export class TwoFlows extends Page {
  readonly others = signal<Node[]>([]);
}

/** Opens a page. */
export async function open<T extends Page>(page: Type<T>, providers: Provider[] = [], id?: string) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(page);
  document.body.append(fixture.nativeElement as HTMLElement);
  const harness = FlowHarness.find(fixture, id);
  await harness.settle();
  const component = fixture.componentInstance;
  const steps: CommittedTransaction[] = [];
  harness.runtime.events.on('transaction', (step) => {
    if (step.meta.label !== 'measure') steps.push(step);
  });
  const root = fixture.nativeElement as HTMLElement;
  return {
    page: component,
    root,
    fixture,
    flow: harness,
    steps,
    element: (selector: string) => {
      const found = root.querySelector<HTMLElement>(selector);
      if (!found) throw new Error(`no ${selector}`);
      return found;
    },
    settle: () => harness.settle(),
  };
}
