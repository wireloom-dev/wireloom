// A smoke test for each page of the group: it renders on the server and in the browser and hydrates, without
// writing anything to the console, and what an agent does there works. Against the built packages, as an application.
import { APP_ID, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  bootstrapApplication,
  provideClientHydration,
  withNoIncrementalHydration,
  type BootstrapContext,
} from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import { WebMcpTestingController, provideWebMcpTesting } from '@wireloom/primitives/webmcp/testing';
import AgentAssistant from './agent-assistant/agent-assistant';
import AgentConfirmDelete from './agent-confirm-delete/agent-confirm-delete';
import AgentTools from './agent-tools/agent-tools';
import AgentTwoFlows from './agent-two-flows/agent-two-flows';

/** Every page, with the id of its flow when it has several, the nodes of it, and the tools an agent finds. */
const pages: [name: string, page: Type<unknown>, flow: string | undefined, nodes: string[], tools: string[]][] = [
  [
    'agent-assistant',
    AgentAssistant,
    undefined,
    ['idea'],
    ['graph_addEdges', 'graph_addNodes', 'graph_describe', 'graph_moveNodes', 'viewport_fitView'],
  ],
  ['agent-confirm-delete', AgentConfirmDelete, undefined, ['final', 'draft-1', 'draft-2'], ['graph_remove']],
  ['agent-tools', AgentTools, undefined, ['plan', 'build', 'test'], ['graph_describe', 'selection_selectAll']],
  [
    'agent-two-flows',
    AgentTwoFlows,
    'plan',
    ['write', 'review'],
    ['done_graph_addNodes', 'done_graph_describe', 'plan_graph_addNodes', 'plan_graph_describe'],
  ],
];

let written: unknown[][] = [];

beforeEach(() => {
  written = [];
  for (const method of ['error', 'warn', 'log', 'info'] as const) {
    vi.spyOn(console, method).mockImplementation((...line: unknown[]) => void written.push(line));
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  // What Angular itself says in development mode is not the page's.
  expect(written.filter(([line]) => !/^Angular (is running|hydrated)/.test(String(line)))).toEqual([]);
});

async function open(page: Type<unknown>, id?: string) {
  // Without WebMCP development mode says so. Here an agent is there.
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), provideWebMcpTesting()] });
  const fixture = TestBed.createComponent(page);
  const flow = FlowHarness.find(fixture, id);
  await flow.settle();
  const element = fixture.nativeElement as HTMLElement;
  return {
    element,
    fixture,
    flow,
    agent: TestBed.inject(WebMcpTestingController),
    /** Waits for the answer of a tool to be on the page. */
    shows: (selector: string, text: string) =>
      vi.waitFor(async () => {
        await flow.settle();
        expect(element.querySelector(selector)?.textContent).toContain(text);
      }),
  };
}

function button(element: HTMLElement, text: string): HTMLButtonElement {
  const found = [...element.querySelectorAll('button')].find((each) => each.textContent.trim() === text);
  if (!found) throw new Error(`no button "${text}"`);
  return found;
}

it.each(pages)('%s renders its nodes, and an agent finds its tools', async (_, page, id, nodes, tools) => {
  const { agent, flow } = await open(page, id);
  expect(flow.nodeIds()).toEqual(nodes);
  const names = agent.tools().map(({ name }) => name);
  expect(names).toEqual(expect.arrayContaining(tools));
});

it('agent-tools: the panel lists the tools of the catalogue, and runs the one that is chosen', async () => {
  const { agent, element, flow, shows } = await open(AgentTools);
  const options = [...element.querySelectorAll('option')].map(({ value }) => value);
  expect([...options].sort()).toEqual(agent.tools().map(({ name }) => name));
  const [select, input] = [element.querySelector('select'), element.querySelector('textarea')];
  if (!select || !input) throw new Error('no panel');
  expect(select.value).toBe('graph_describe');

  select.value = 'graph_addNodes';
  select.dispatchEvent(new Event('change'));
  await flow.settle();
  button(element, 'Run').click();
  await shows('output', '"added"');
  expect(flow.nodeIds()).toContain('review');

  input.value = '{ "nodes": 5 }';
  input.dispatchEvent(new Event('input'));
  await flow.settle();
  button(element, 'Run').click();
  await shows('output', 'invalid-input');
});

it('agent-assistant: builds a diagram tool by tool', async () => {
  const { element, flow, shows } = await open(AgentAssistant);
  for (const line of ['graph_describe', 'graph_addNodes', 'graph_addEdges', 'graph_moveNodes', 'viewport_fitView']) {
    button(element, 'Next step').click();
    await shows('ol', `${line} worked`);
  }
  expect(flow.nodeIds()).toEqual(['idea', 'write', 'review', 'release']);
  expect(flow.edgeIds()).toHaveLength(3);
  expect(flow.node('release').position()).toEqual({ x: 0, y: 300 });
  expect(button(element, 'Next step').disabled).toBe(true);
});

it('agent-confirm-delete: deletes only what the user allows, whoever the agent is', async () => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement, value?: string) {
    if (!this.open) return;
    this.open = false;
    if (value !== undefined) this.returnValue = value;
    this.dispatchEvent(new Event('close'));
  };
  const { agent, element, flow, shows } = await open(AgentConfirmDelete);
  const dialog = element.querySelector('dialog');
  if (!dialog) throw new Error('no dialog');
  const drafts = 'Let the assistant delete the drafts';

  button(element, drafts).click();
  await shows('dialog', 'draft-2');
  expect(dialog.open).toBe(true);
  dialog.close('no');
  await shows('output', 'Nothing was changed');
  expect(flow.nodeIds()).toHaveLength(3);

  const call = agent.call('graph_remove', { nodes: ['draft-1', 'draft-2'] });
  await shows('dialog', 'An agent wants to:');
  dialog.close('yes');
  expect(await call).toMatchObject({ ok: true });
  expect(flow.nodeIds()).toEqual(['final']);
  expect(flow.edgeIds()).toEqual([]);
});

it('agent-confirm-delete: the question goes when the agent does not wait any more', async () => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  const { agent, element, flow, shows } = await open(AgentConfirmDelete);
  const stop = new AbortController();
  const call = agent.call('graph_remove', { nodes: ['draft-1'] }, { signal: stop.signal });
  await shows('dialog', 'draft-1');
  stop.abort();
  expect(await call).toMatchObject({ ok: false, error: { code: 'unavailable' } });
  await flow.settle();
  expect(element.querySelector('dialog')?.open).toBe(false);
  expect(flow.nodeIds()).toHaveLength(3);
});

it('agent-two-flows: a tool changes the flow of its prefix only', async () => {
  const { agent, element, fixture, flow } = await open(AgentTwoFlows, 'done');
  const add = { nodes: [{ id: 'new', data: { label: 'New' } }] };
  expect(await agent.call('done_graph_addNodes', add)).toMatchObject({ ok: true });
  await flow.settle();
  expect(flow.nodeIds()).toEqual(['idea', 'new']);
  const plan = FlowHarness.find(fixture, 'plan');
  expect(plan.nodeIds()).toEqual(['write', 'review']);
  button(element, 'Call plan_graph_addNodes').click();
  await vi.waitFor(() => {
    expect(plan.nodeIds()).toHaveLength(3);
  });
  await flow.settle();
});

// Last: it replaces the document of the tests.
it.each(pages)('%s is rendered on the server and hydrates', async (name, page) => {
  // The page is the root of the application, under an element of its own name.
  const selector = `app-${name}`;
  // Another application is on this document already.
  const providers = [
    { provide: APP_ID, useValue: name },
    provideClientHydration(withNoIncrementalHydration()),
    provideWebMcpTesting(),
  ];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(page, { providers: [provideServerRendering(), ...providers] }, context),
    { document: `<html><head></head><body><${selector}></${selector}></body></html>`, url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const server = [...document.querySelectorAll(`${selector}, ${selector} *`)];
  expect(document.querySelector('[ngh]')).not.toBeNull();
  const application = await bootstrapApplication(page, { providers });
  await application.whenStable();
  expect(server.filter((element) => !element.isConnected)).toEqual([]);
  expect(application.injector.get(WebMcpTestingController).tools()).not.toEqual([]);
  application.destroy();
  document.body.replaceChildren();
});
