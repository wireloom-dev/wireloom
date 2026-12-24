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
import AgUiCopilot from './ag-ui-copilot/ag-ui-copilot';
import AgUiSharedState from './ag-ui-shared-state/ag-ui-shared-state';
import AgUiWorkflow from './ag-ui-workflow/ag-ui-workflow';

const pages: [name: string, page: Type<unknown>, nodes: string[]][] = [
  ['ag-ui-copilot', AgUiCopilot, ['write', 'release', 'draft-1', 'draft-2']],
  ['ag-ui-shared-state', AgUiSharedState, ['old']],
  ['ag-ui-workflow', AgUiWorkflow, ['collect', 'write', 'approve', 'publish']],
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
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const element = fixture.nativeElement as HTMLElement;
  return {
    element,
    flow,
    press: (text: string) => {
      const button = [...element.querySelectorAll('button')].find((each) => each.textContent.trim() === text);
      if (!button || button.disabled) throw new Error(`no button "${text}"`);
      button.click();
    },
    /** Waits until something holds on the page. */
    until: (check: () => void) =>
      vi.waitFor(
        async () => {
          await flow.settle();
          check();
        },
        { timeout: 8_000 },
      ),
  };
}

it.each(pages)('%s renders its nodes', async (_, page, nodes) => {
  const { flow } = await open(page);
  expect(flow.nodeIds()).toEqual(nodes);
});

describe('ag-ui-copilot', () => {
  beforeEach(() => {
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
  });

  it('edits through a tool, tells how it went, and undo takes the call back as one step', async () => {
    const { element, flow, press, until } = await open(AgUiCopilot);
    press('Add a review step');
    await until(() => {
      expect(element.querySelector('ol')?.textContent).toContain('Done.');
    });
    expect(flow.nodeIds()).toHaveLength(5);
    expect(flow.edgeIds()).toHaveLength(3);
    await flow.press('Control+z');
    expect(flow.nodeIds()).toHaveLength(4);
    expect(flow.edgeIds()).toHaveLength(1);
  });

  it('knows the visible part and the selection', async () => {
    const { element, press, until } = await open(AgUiCopilot);
    press('What do I see?');
    await until(() => {
      expect(element.querySelector('ol')?.textContent).toMatch(/Nothing is selected\. The user sees the area/);
    });
  });

  it('deletes what the user allows, and nothing when the user refuses or stops the run', async () => {
    const { element, flow, press, until } = await open(AgUiCopilot);
    const dialog = element.querySelector('dialog');
    const isAsked = (yes: boolean) =>
      until(() => {
        expect(dialog?.open).toBe(yes);
      });
    press('Delete the drafts');
    await isAsked(true);
    dialog?.close('no');
    await until(() => {
      expect(element.querySelector('ol')?.textContent).toContain('I was not allowed to do that');
    });
    await until(() => {
      press('Delete the drafts');
    });
    await isAsked(true);
    press('Stop');
    await isAsked(false);
    expect(flow.nodeIds()).toHaveLength(4);
    await until(() => {
      press('Delete the drafts');
    });
    await isAsked(true);
    dialog?.close('yes');
    await until(() => {
      expect(flow.nodeIds()).toEqual(['write', 'release']);
    });
    await until(() => {
      expect(element.querySelector('ol')?.textContent).toContain('Done.');
    });
  });
});

it('ag-ui-shared-state: the agent draws, and a change that does not fit is refused with a reason', async () => {
  const { element, flow, press, until } = await open(AgUiSharedState);
  const says = (text: string) =>
    until(() => {
      expect(element.querySelector('[role=status]')?.textContent).toContain(text);
    });
  press('Let the agent draw');
  await says('The diagram is ready.');
  expect(flow.nodeIds()).toEqual(['0', '1', '2', '3', '4']);
  expect(flow.edgeIds()).toHaveLength(4);
  expect(flow.node('4').position()).toEqual({ x: 200, y: 180 });
  await until(() => {
    press('Send a change that does not fit');
  });
  await says('Refused: There is nothing at this path.');
  expect(flow.element.textContent).not.toContain('Never seen');

  // One patch is one step, and so is the snapshot; the refused one is none.
  await flow.press('Control+z');
  expect(flow.node('4').position()).toEqual({ x: 0, y: 360 });
  expect(flow.element.textContent).toContain('Ship');
  expect(flow.element.textContent).not.toContain('Ship today');
  for (let patches = 0; patches < 5; patches += 1) await flow.press('Control+z');
  expect(flow.nodeIds()).toEqual([]);
  await flow.press('Control+z');
  expect(flow.nodeIds()).toEqual(['old']);
}, 15_000);

it.each([
  ['Publish it', 'The report is published.', ['done', 'done', 'done', 'done']],
  ['Do not publish it', 'The report was not approved.', ['done', 'done', 'failed', '']],
])(
  'ag-ui-workflow: lights up, asks, and goes on with "%s"',
  async (answer, end, last) => {
    const { element, press, until } = await open(AgUiWorkflow);
    const words = () => [...element.querySelectorAll('.word')].map(({ textContent }) => textContent);
    const seen = new Set<string>();
    const heard: string[] = [];
    const status = element.querySelector('[role=status]');
    if (!status) throw new Error('no status');
    const listener = new MutationObserver(() => heard.push(status.textContent));
    listener.observe(status, { childList: true, characterData: true, subtree: true });
    press('Run the workflow');
    await until(() => {
      seen.add(words().join(','));
      expect(element.textContent).toContain('Shall the report be published?');
    });
    expect(words()).toEqual(['done', 'done', 'waits for you', '']);
    expect(seen).toContain('working,,,');
    press(answer);
    await until(() => {
      expect(element.textContent).toContain(end);
    });
    expect(words()).toEqual(last);
    listener.disconnect();
    // Once for each change of the state, and not for each event.
    expect(heard).toHaveLength(4);
  },
  15_000,
);

// Last: it replaces the document of the tests.
it.each(pages)('%s is rendered on the server and hydrates', async (name, page) => {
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
  const application = await bootstrapApplication(page, { providers });
  await application.whenStable();
  expect(server.filter((element) => !element.isConnected)).toEqual([]);
  application.destroy();
  document.body.replaceChildren();
});
