// A smoke test for each page of the group: it renders on the server and in the browser and hydrates, without
// writing anything to the console, and what the scripted agent does there works. Against the built packages.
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
import A2uiAnswer from './a2ui-answer/a2ui-answer';
import A2uiCards from './a2ui-cards/a2ui-cards';
import A2uiStream from './a2ui-stream/a2ui-stream';

const pages: [name: string, page: Type<unknown>, nodes: string[]][] = [
  ['a2ui-answer', A2uiAnswer, ['order', 'stock', 'pack', 'buy', 'ship']],
  ['a2ui-cards', A2uiCards, ['write', 'review', 'publish']],
  ['a2ui-stream', A2uiStream, []],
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

async function open(page: Type<unknown>) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(page);
  await fixture.whenStable();
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const element = fixture.nativeElement as HTMLElement;
  return { element, flow, status: () => element.querySelector('[role=status]')?.textContent };
}

it.each(pages)('%s renders its nodes', async (_, page, nodes) => {
  const { flow } = await open(page);
  expect(flow.nodeIds()).toEqual(nodes);
});

it('a2ui-answer: the agent hears which step is selected', async () => {
  const { flow, status } = await open(A2uiAnswer);
  expect(flow.edgeIds()).toHaveLength(5);
  await flow.node('pack').click();
  await flow.advance(1000);
  expect(status()).toContain('about four hours');
});

it('a2ui-stream: the diagram grows, and a node that was moved stays', async () => {
  const { element, flow, status } = await open(A2uiStream);
  const until = (check: () => void) =>
    vi.waitFor(
      async () => {
        await flow.settle();
        check();
      },
      { timeout: 10_000 },
    );
  element.querySelector('button')?.click();
  await until(() => {
    expect(flow.nodeIds()).toContain('Clean');
  });
  await flow.node('Clean').dragTo({ x: 100, y: 400 });
  await until(() => {
    expect(status()).toBe('The diagram is ready.');
  });
  expect(flow.nodeIds()).toHaveLength(5);
  expect(flow.edgeIds()).toHaveLength(4);
  expect(flow.node('Clean').position()).toEqual({ x: 100, y: 400 });
  expect(element.textContent).toContain('Report: done');
  await flow.node('Test').drag({ x: 0, y: 50 });
  expect(status()).toBe('The agent knows where you have put Test.');
}, 15_000);

// Last: it replaces the document of the tests.
it.each(pages)('%s is rendered on the server and hydrates', async (name, page, nodes) => {
  const selector = `app-${name}`;
  // Another application is on this document already.
  const providers = [{ provide: APP_ID, useValue: name }, provideClientHydration(withNoIncrementalHydration())];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(page, { providers: [provideServerRendering(), ...providers] }, context),
    { document: `<html><head></head><body><${selector}></${selector}></body></html>`, url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const server = [...document.querySelectorAll(`${selector}, ${selector} *`)];
  expect(document.querySelector('[ngh]')).not.toBeNull();
  expect(document.querySelectorAll('.angular-flow__node')).toHaveLength(nodes.length);
  const application = await bootstrapApplication(page, { providers });
  await application.whenStable();
  expect(server.filter((element) => !element.isConnected)).toEqual([]);
  application.destroy();
  document.body.replaceChildren();
});
