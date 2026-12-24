import { ApplicationRef, Component, ViewEncapsulation } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom } from '@wireloom/core';
import { Page, ReactiveNode, SignalNode, task } from './forms-page.test-d';

@Component({
  selector: 'app-root',
  imports: [Wireloom],
  template: `<wire-loom
    style="display: block; width: 800px; height: 600px"
    [nodeTypes]="nodeTypes()"
    [(nodes)]="nodes"
  />`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class App extends Page {
  constructor() {
    super();
    this.nodeTypes.set({ signal: SignalNode, reactive: ReactiveNode });
    this.nodes.set([task('s', 0, { title: 'Signal' }, 'signal'), task('r', 300, { title: 'Reactive' }, 'reactive')]);
  }
}

it('renders the fields on the server, and is hydrated without a mismatch and without an edit', async () => {
  const providers = [provideClientHydration()];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(App, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const field = (id: string) => document.querySelector<HTMLInputElement>(`[data-id="${id}"] .title`);
  const [signal, reactive] = [field('s'), field('r')];
  expect(signal).not.toBeNull();
  expect(reactive).not.toBeNull();

  const errors = vi.spyOn(console, 'error');
  const app = await bootstrapApplication(App, { providers });
  const settled = () => app.injector.get(ApplicationRef).whenStable();
  await settled();
  expect([field('s'), field('r')]).toEqual([signal, reactive]);
  expect([signal?.value, reactive?.value]).toEqual(['Signal', 'Reactive']);
  const [component] = app.components;
  const { nodes } = component?.instance as App;
  expect(nodes().map(({ data }) => data)).toEqual([{ title: 'Signal' }, { title: 'Reactive' }]);

  // The caret stays where somebody types, although every key goes through the data and back.
  for (const element of [signal, reactive]) {
    if (!element) continue;
    element.focus();
    element.setRangeText('x', 1, 1, 'end');
    element.dispatchEvent(new Event('input', { bubbles: true }));
    await settled();
    expect(element.selectionStart).toBe(2);
  }
  expect(nodes().map(({ data }) => data['title'])).toEqual(['Sxignal', 'Rxeactive']);
  expect(errors).not.toHaveBeenCalled();
  app.destroy();
  errors.mockRestore();
  document.body.replaceChildren();
});
