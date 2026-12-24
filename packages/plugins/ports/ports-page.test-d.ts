import { Component, Directive, ViewEncapsulation, input, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  FlowProvider,
  Handle,
  Wireloom,
  type CommittedTransaction,
  type Connection,
  type Edge,
  type IsValidConnection,
  type Node,
  type NodeTypes,
} from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import {
  WlPort,
  WlPorts,
  injectPorts,
  type FlowPorts,
  type PortMessage,
  type PortResolver,
  type PortTypes,
} from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

export const types: PortTypes = {
  number: { accepts: ['integer'], label: 'Number' },
  integer: { label: 'Integer' },
  text: { accepts: '*', label: 'Text' },
};

interface PortData extends Record<string, unknown> {
  readonly in?: string;
  readonly out?: string;
  readonly max?: number;
}

@Component({
  imports: [Handle, WlPort],
  template: `
    @if (data().in; as type) {
      <wl-handle type="target" position="left" id="in" [wlPort]="type" [portMax]="data().max" />
    }
    @if (data().out; as type) {
      <wl-handle type="source" position="right" id="out" [wlPort]="type" />
    }
  `,
  encapsulation: ViewEncapsulation.None,
})
export class PortNode {
  readonly data = input.required<PortData>();
}

export const node = (id: string, x: number, data: PortData, type = 'port'): Node => ({
  id,
  type,
  position: { x, y: 0 },
  data: { ...data },
  handles: [
    ...(data.in ? [{ id: 'in', type: 'target' as const, position: 'left' as const, x: 0, y: 15 }] : []),
    ...(data.out ? [{ id: 'out', type: 'source' as const, position: 'right' as const, x: 100, y: 15 }] : []),
  ],
});

export const edge = (source: string, target: string): Edge => ({
  id: `${source}-${target}`,
  source,
  sourceHandle: 'out',
  target,
  targetHandle: 'in',
});

export const connection = (source: string, target: string): Connection => ({
  source,
  sourceHandle: 'out',
  target,
  targetHandle: 'in',
});

/** Two integers and a text on the left, a number that takes one edge, a text and an integer on the right. */
@Directive()
export abstract class Page {
  readonly types = signal(types);
  readonly nodeTypes: NodeTypes = { port: PortNode };
  readonly nodes = signal<Node[]>([
    node('int', 0, { out: 'integer' }),
    node('int2', 200, { out: 'integer' }),
    node('txt', 400, { out: 'text' }),
    node('num', 600, { in: 'number', out: 'number', max: 1 }),
    node('any', 800, { in: 'text' }),
    node('whole', 1000, { in: 'integer' }),
  ]);
  readonly edges = signal<Edge[]>([]);
  readonly valid = signal<IsValidConnection>(() => true);
  readonly portOf = signal<PortResolver | undefined>(undefined);
  readonly mode = signal<'strict' | 'loose'>('strict');
}

let found: FlowPorts | undefined;

@Component({
  selector: 'app-why',
  template: `<p class="why">{{ ports.refusal()?.message }}</p>`,
  encapsulation: ViewEncapsulation.None,
})
export class Why {
  readonly ports = (found = injectPorts());
}

const flowInputs = `[nodeTypes]="nodeTypes" [connectionMode]="mode()" [isValidConnection]="valid()" edgesReconnectable
  [(nodes)]="nodes" [(edges)]="edges"`;

@Component({
  imports: [Why, WlPorts, Wireloom],
  template: `<wire-loom [wlPorts]="types()" [portOf]="portOf()" ${flowInputs}><app-why /></wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
export class OnFlow extends Page {}

@Component({
  imports: [FlowProvider, Why, WlPorts, Wireloom],
  template: `<wl-flow-provider [wlPorts]="types()"><app-why /><wire-loom ${flowInputs} /></wl-flow-provider>`,
  encapsulation: ViewEncapsulation.None,
})
export class OnProvider extends Page {}

@Component({
  imports: [Why, Wireloom],
  template: `
    <wire-loom [nodeTypes]="nodeTypes" [(nodes)]="nodes" [(edges)]="edges">
      <app-why />
    </wire-loom>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class WithoutRules extends Page {}

@Component({
  imports: [WlPorts, Wireloom],
  template: `<wire-loom [wlPorts]="types()" [portMessage]="message" ${flowInputs} />`,
  encapsulation: ViewEncapsulation.None,
})
export class InGerman extends Page {
  readonly message: PortMessage = ({ reason, source }, of) =>
    reason === 'type' ? `Passt nicht: ${of[source?.type ?? '']?.label ?? ''}` : '';
}

/** Opens a page. */
export async function open<T extends Page>(page: Type<T>, prepare?: (page: T) => void, providers: Provider[] = []) {
  found = undefined;
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(page);
  prepare?.(fixture.componentInstance);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => steps.push(step));
  const handle = (id: string, type: 'source' | 'target') =>
    flow.node(id).handle(type, type === 'source' ? 'out' : 'in');
  return {
    fixture,
    flow,
    steps,
    page: fixture.componentInstance,
    root: fixture.nativeElement as HTMLElement,
    handle,
    ports: () => {
      if (!found) throw new Error('The page has no app-why.');
      return found;
    },
    said: () => flow.runtime.announcer.message(),
    drag: (source: string, target: string) => handle(source, 'source').connectTo(handle(target, 'target')),
    /** The edges as `a>b`. */
    connected: () => fixture.componentInstance.edges().map(({ source, target }) => `${source}>${target}`),
  };
}
