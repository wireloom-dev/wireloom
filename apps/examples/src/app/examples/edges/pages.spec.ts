// A smoke test for each page of the group: it renders on the server and in the browser and hydrates, without
// writing anything to the console. Against the built packages, as an application.
import { type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import AddNodeOnEdgeDrop from './add-node-on-edge-drop/add-node-on-edge-drop';
import CancelConnection from './cancel-connection/cancel-connection';
import CustomConnectionLine from './custom-connection-line/custom-connection-line';
import DefaultEdgeOverwrite from './default-edge-overwrite/default-edge-overwrite';
import EasyConnect from './easy-connect/easy-connect';
import EdgeRenderer from './edge-renderer/edge-renderer';
import EdgeRouting from './edge-routing/edge-routing';
import EdgeToolbar from './edge-toolbar/edge-toolbar';
import EdgeTypes from './edge-types/edge-types';
import Edges from './edges/edges';
import FloatingEdges from './floating-edges/floating-edges';
import ReconnectEdge from './reconnect-edge/reconnect-edge';
import SnapHandle from './snap-handle/snap-handle';
import Undirectional from './undirectional/undirectional';
import Validation from './validation/validation';

/** Every page, with the number of its nodes and of its edges. */
const pages: [string, Type<unknown>, number, number][] = [
  ['add-node-on-edge-drop', AddNodeOnEdgeDrop, 1, 0],
  ['cancel-connection', CancelConnection, 3, 1],
  ['custom-connection-line', CustomConnectionLine, 2, 0],
  ['default-edge-overwrite', DefaultEdgeOverwrite, 2, 1],
  ['easy-connect', EasyConnect, 4, 0],
  ['edge-renderer', EdgeRenderer, 5, 4],
  ['edge-routing', EdgeRouting, 20, 10],
  ['edge-toolbar', EdgeToolbar, 3, 3],
  ['edge-types', EdgeTypes, 160, 80],
  ['edges', Edges, 15, 14],
  ['floating-edges', FloatingEdges, 9, 8],
  ['reconnect-edge', ReconnectEdge, 6, 3],
  ['snap-handle', SnapHandle, 3, 0],
  ['undirectional', Undirectional, 9, 12],
  ['validation', Validation, 4, 0],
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

async function open<Page>(page: Type<Page>) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(page);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  return { element: fixture.nativeElement as HTMLElement, flow };
}

it.each(pages)('%s renders its nodes and edges', async (_, page, nodes, edges) => {
  const { flow } = await open(page);
  expect(flow.nodeIds()).toHaveLength(nodes);
  expect(flow.edgeIds()).toHaveLength(edges);
});

it('validation: isValidConnection lets only node B be the target', async () => {
  const { flow } = await open(Validation);
  await flow.node('0').handle('source').connectTo(flow.node('A').handle('target'));
  expect(flow.edgeIds()).toEqual([]);
  await flow.node('0').handle('source').connectTo(flow.node('B').handle('target'));
  expect(flow.edgeIds()).toHaveLength(1);
});

it('undirectional: in the loose mode a source is connected to a source', async () => {
  const { flow } = await open(Undirectional);
  await flow.node('10').handle('source', 'right').connectTo(flow.node('02').handle('source', 'top'));
  expect(flow.edgeIds()).toHaveLength(13);
});

it('edge-toolbar: the button of a toolbar deletes its edge', async () => {
  const { element, flow } = await open(EdgeToolbar);
  element.querySelector<HTMLButtonElement>('[aria-label="Delete edge e1-3"]')?.click();
  await flow.settle();
  expect(flow.edgeIds()).toEqual(['e1-2', 'e3-2']);
});

// Last: it replaces the document of the tests.
it.each(pages)('%s is rendered on the server and hydrates', async (name, page) => {
  // The page is the root of the application, under an element of its own name.
  const selector = `app-${name}`;
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(page, { providers: [provideServerRendering(), provideClientHydration()] }, context),
    { document: `<html><head></head><body><${selector}></${selector}></body></html>`, url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const elements = () => [...document.querySelectorAll(`${selector}, ${selector} *`)];
  const server = elements();
  expect(document.querySelector('[ngh]')).not.toBeNull();
  const application = await bootstrapApplication(page, { providers: [provideClientHydration()] });
  await application.whenStable();
  expect(server.filter((element) => !element.isConnected)).toEqual([]);
  application.destroy();
  document.body.replaceChildren();
});
