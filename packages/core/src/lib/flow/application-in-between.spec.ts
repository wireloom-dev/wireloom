// To let a write of the application come in, the flow renders the application in the middle of a call. What the
// application does then must not harm the call: it may throw, and it may call the flow again.
import { Component, ErrorHandler, afterEveryRender, effect, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { Node } from '@wireloom/kernel';
import { injectFlow, provideFlow } from '@wireloom/primitives';
import { provideWireloomTesting } from '@wireloom/primitives/testing';
import { Wireloom } from './wireloom';

const node = (id: string): Node => ({ id, position: { x: 0, y: 0 }, width: 100, height: 40, data: {} });

@Component({
  imports: [Wireloom],
  providers: [provideFlow()],
  template: `
    @if (brokenBefore()) {
      {{ fail() }}
    }
    <wire-loom [(nodes)]="nodes" />
    @if (brokenAfter()) {
      {{ fail() }}
    }
  `,
})
class Page {
  readonly flow = injectFlow();
  readonly nodes = signal<Node[]>([node('a')]);
  readonly brokenBefore = signal(false);
  readonly brokenAfter = signal(false);
  readonly brokenEffect = signal(false);
  readonly brokenHook = signal(false);
  /** Called by an effect, or by a hook, once it is set. */
  readonly inEffect = signal<(() => void) | undefined>(undefined);
  inHook: (() => void) | undefined;

  constructor() {
    effect(() => {
      if (this.brokenEffect()) this.fail();
      this.inEffect()?.();
    });
    afterEveryRender(() => {
      if (this.brokenHook()) {
        this.brokenHook.set(false);
        this.fail();
      }
      this.inHook?.();
    });
  }
  thrown = 0;
  fail(): never {
    this.thrown += 1;
    throw new Error('of the application');
  }
  readonly ids = (): string[] => this.nodes().map(({ id }) => id);
}

describe('while a call of the flow lets the write of the application come in', () => {
  const reported: unknown[] = [];
  let page: Page;
  let fixture: ComponentFixture<Page>;

  beforeEach(async () => {
    reported.length = 0;
    TestBed.configureTestingModule({
      providers: [
        provideWireloomTesting(),
        { provide: ErrorHandler, useValue: { handleError: (error: unknown) => reported.push(error) } },
      ],
    });
    fixture = TestBed.createComponent(Page);
    page = fixture.componentInstance;
    await fixture.whenStable();
  });

  it.each(['brokenBefore', 'brokenAfter', 'brokenEffect', 'brokenHook'] as const)(
    'an error of the application (%s) is reported once each time, and the call does what it has to',
    async (broken) => {
      page[broken].set(true);
      page.flow.addNodes(node('flow'));
      expect(page.ids()).toEqual(['a', 'flow']);
      expect(page.flow.getNodes()).toEqual(page.nodes());
      // It hears of the errors as well.
      await fixture.whenStable().catch(() => undefined);
      expect(page.thrown).toBeGreaterThan(0);
      expect(reported).toHaveLength(page.thrown);

      page[broken].set(false);
      page.flow.addNodes(node('next'));
      await fixture.whenStable();
      expect(page.ids()).toEqual(['a', 'flow', 'next']);
      expect(page.flow.getNodes()).toEqual(page.nodes());
      expect(reported).toHaveLength(page.thrown);
    },
  );

  it('an error that happens once is reported once, and comes out of no call', () => {
    page.inEffect.set(() => {
      page.fail();
    });
    page.flow.updateNode('a', { className: 'called' });
    expect(page.nodes()[0]?.className).toBe('called');
    expect([page.thrown, reported.length]).toEqual([1, 1]);
  });

  it('an effect calls the flow: its nodes are there, before the ones of the call', async () => {
    page.inEffect.set(() => {
      page.nodes.update((nodes) => [...nodes, node('written in the effect')]);
      page.flow.addNodes(node('called in the effect'));
    });
    page.flow.addNodes(node('flow'));
    const all = ['a', 'written in the effect', 'called in the effect', 'flow'];
    expect(page.ids()).toEqual(all);
    await fixture.whenStable();
    expect(page.ids()).toEqual(all);
    expect(page.flow.getNodes()).toEqual(page.nodes());
    expect(reported).toEqual([]);
  });

  it('a hook calls the flow after every render: each call counts once, and it ends', async () => {
    let calls = 0;
    page.inHook = () => {
      if (calls === 5) return;
      calls += 1;
      page.flow.addNodes(node(`hook ${String(calls)}`));
    };
    page.nodes.update((nodes) => [...nodes, node('app')]);
    page.flow.addNodes(node('flow'));
    await fixture.whenStable();
    expect(page.ids()).toHaveLength(8);
    expect(page.ids().filter((id) => id.startsWith('hook'))).toEqual([
      'hook 1',
      'hook 2',
      'hook 3',
      'hook 4',
      'hook 5',
    ]);
    expect(page.ids().slice(0, 2)).toEqual(['a', 'app']);
    expect(page.ids()).toContain('flow');
    expect(page.flow.getNodes()).toEqual(page.nodes());
    expect(reported).toEqual([]);
  });

  it('a hook that calls the flow with the same value every time does not keep the page busy', async () => {
    let runs = 0;
    page.inHook = () => {
      runs += 1;
      page.flow.updateNode('a', { className: 'hook' });
    };
    page.flow.addNodes(node('flow'));
    await fixture.whenStable();
    const settled = runs;
    await new Promise((done) => setTimeout(done, 100));
    expect(runs - settled).toBeLessThan(3);
    expect(page.nodes()[0]?.className).toBe('hook');
    expect(reported).toEqual([]);
  });
});
