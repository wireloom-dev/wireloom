import { Component, ViewEncapsulation, input, output, signal, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Node } from '@wireloom/kernel';
import { FlowProvider, WlFlow, provideWireloom, withCommands, type FlowErrorEvent } from '@wireloom/primitives';
import { withAgentTools, type AgentToolOptions } from '@wireloom/primitives/agent-tools';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { withWebMcp, type WebMcpOptions } from './public-api';

/*
 * What the specs of this directory share: a page with one or two diagrams that come and go. With this name the
 * file is type checked, and is neither run as a spec nor shipped or counted.
 */

/** Whether the command `app.save` can run. */
export const canSave = signal(true);

const save = withCommands({
  id: 'app.save',
  canExecute: () => canSave(),
  execute: () => 'saved',
  tool: { description: 'Saves the diagram.', inputSchema: { type: 'object' }, outputSchema: { type: 'string' } },
});

@Component({
  selector: 'app-diagram',
  encapsulation: ViewEncapsulation.None,
  imports: [FlowProvider, WlFlow],
  template: `
    <wl-flow-provider [initialNodes]="nodes">
      <div wlFlow [id]="name()" (flowError)="problem.emit($event)"></div>
    </wl-flow-provider>
  `,
})
export class Diagram {
  readonly nodes: Node[] = ['a', 'b'].map((id) => ({ id, position: { x: 0, y: 0 }, data: {} }));
  readonly name = input.required<string>();
  readonly problem = output<FlowErrorEvent>();
}

@Component({
  selector: 'app-prefixed',
  encapsulation: ViewEncapsulation.None,
  imports: [Diagram],
  providers: [provideWireloom(withAgentTools({ prefix: 'right_' }), withWebMcp())],
  template: '<app-diagram name="right" (problem)="problem.emit($event)" />',
})
export class Prefixed {
  readonly problem = output<FlowErrorEvent>();
}

@Component({
  encapsulation: ViewEncapsulation.None,
  imports: [Diagram, Prefixed],
  template: `
    @if (left()) {
      <app-diagram name="left" (problem)="problems.push($event)" />
    }
    @if (right() === 'prefix') {
      <app-prefixed (problem)="problems.push($event)" />
    } @else if (right()) {
      <app-diagram name="right" (problem)="problems.push($event)" />
    }
  `,
})
export class Diagrams {
  readonly left = signal(true);
  readonly right = signal<boolean | 'prefix'>(false);
  readonly problems: FlowErrorEvent[] = [];
}

/** What the application says. */
export interface ApplicationOptions extends AgentToolOptions {
  readonly webMcp?: WebMcpOptions;
  readonly providers?: Provider[];
}

/** What a test starts from. */
export interface Start extends ApplicationOptions {
  readonly right?: boolean | 'prefix';
}

export interface Page {
  readonly page: Diagrams;
  /** The first flow. */
  readonly flow: FlowHarness;
  /** Waits until the page is still, and the browser has answered. */
  readonly settle: () => Promise<void>;
  /** The codes and messages of `(flowError)`. */
  readonly problems: () => string[];
  /** The ids of the nodes of the first flow. */
  readonly nodes: () => string[];
}

/** The providers of an application whose flows an agent of the browser can use. */
export function agentProviders({ webMcp, providers = [], ...options }: ApplicationOptions = {}): Provider[] {
  return [
    provideWireloomTesting(),
    provideWireloom(withAgentTools({ expose: ['graph.addNodes', 'graph.remove', 'app.save'], ...options }), save),
    provideWireloom(withWebMcp(webMcp)),
    ...providers,
  ];
}

/** Opens a page with the nodes `a` and `b` in the first flow. */
export async function openPage({ right = false, ...application }: Start = {}): Promise<Page> {
  canSave.set(true);
  TestBed.configureTestingModule({ providers: agentProviders(application) });
  const fixture = TestBed.createComponent(Diagrams);
  const page = fixture.componentInstance;
  page.right.set(right);
  const flow = FlowHarness.find(fixture, 'left');
  const { nodes } = flow.runtime;
  const settle = async (): Promise<void> => {
    await flow.settle();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
  };
  await settle();
  return {
    page,
    flow,
    settle,
    problems: () => page.problems.map(({ code, message }) => `${code}: ${message}`),
    nodes: () => [...nodes.ids()],
  };
}
