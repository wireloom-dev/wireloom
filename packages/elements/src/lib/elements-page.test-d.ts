import { DestroyRef, getDebugNode, inject, provideEnvironmentInitializer, type DebugElement } from '@angular/core';
import type { Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { defineWireloomElement } from './define-element';
import type { WireloomElement, WireloomElementOptions } from './types';

/** How many applications have started, and how many have ended. */
export interface Applications {
  started: number;
  ended: number;
}

let names = 0;

/** Defines an element with a name of its own: a name cannot be given back, and each test needs its options. */
export function define(options: WireloomElementOptions = {}): { name: string; applications: Applications } {
  const applications = { started: 0, ended: 0 };
  const name = `test-flow-${String((names += 1))}`;
  const count = provideEnvironmentInitializer(() => {
    applications.started += 1;
    inject(DestroyRef).onDestroy(() => (applications.ended += 1));
  });
  defineWireloomElement(name, {
    ...options,
    providers: [provideWireloomTesting(), count, ...(options.providers ?? [])],
  });
  return { name, applications };
}

/** Three nodes in a row. */
export const row = (): Node[] =>
  ['a', 'b', 'c'].map((id, index) => ({ id, position: { x: index * 300, y: 0 }, data: { label: id } }));

export const create = (name: string): WireloomElement => document.createElement(name) as WireloomElement;

/** Puts the element into the page and waits for its flow. */
export async function show(element: WireloomElement): Promise<FlowHarness> {
  document.body.append(element);
  return flowOf(element);
}

/** The flow of an element that is in the page. */
export async function flowOf(element: Element): Promise<FlowHarness> {
  await vi.waitFor(() => {
    if (!element.querySelector('wire-loom')) throw new Error('not started');
  });
  const flow = FlowHarness.find({ debugElement: getDebugNode(element.querySelector('wire-loom')) as DebugElement });
  await flow.settle();
  return flow;
}

/** The texts of the nodes in the page. */
export const labels = (element: Element): (string | undefined)[] =>
  [...element.querySelectorAll('.angular-flow__node')].map((node) => node.textContent.trim());

/** Lets everything end that ends in a microtask. */
export const turn = (): Promise<void> => new Promise((done) => setTimeout(done));
