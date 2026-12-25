import { A2uiRendererService, SurfaceComponent, provideA2UI } from '@a2ui/angular';
import { Component, ViewEncapsulation, inject } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { provideWireloom } from '@wireloom/core';
import { A2uiFlow } from './a2ui-flow';
import { flowCatalog } from './public-api';
import { bound, surface } from './surface-page.test-d';

@Component({
  selector: 'app-root',
  imports: [A2uiFlow],
  template: `<wl-a2ui-flow [nodes]="nodes" [edges]="edges" (problem)="problems.push($event)" />
    <wl-a2ui-flow [nodes]="nodes" [settings]="{ limits: { nodes: 1 } }" (problem)="problems.push($event)" />`,
  encapsulation: ViewEncapsulation.None,
})
class App {
  readonly nodes = { a: { label: '<script>x()</script>' }, b: { label: 'B' } };
  readonly edges = { ab: { source: 'a', target: 'b' }, ax: { source: 'a', target: 'x' } };
  readonly problems = problems;
}
const problems: unknown[] = [];

it('renders the laid out diagram on the server, and reports nothing from there', async () => {
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(App, { providers: [provideServerRendering(), provideWireloom()] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  expect(html).toContain('data-id="a"');
  expect(html).toContain('&lt;script&gt;x()&lt;/script&gt;');
  expect(html).not.toContain('<script>x()');
  // Below the first node: two lines of it and 60 px of space.
  expect(html).toMatch(/translate\(0px, ?112px\)[^>]*data-id="b"/);
  expect(html).toMatch(/class="angular-flow__edge-path" d="M/);
  expect(html).toContain('The diagram has more than 1 nodes and is not shown.');
  expect(problems).toEqual([]);
});

@Component({
  selector: 'app-root',
  imports: [SurfaceComponent],
  template: `<a2ui-surface surfaceId="s" />`,
  encapsulation: ViewEncapsulation.None,
})
class Answer {
  constructor() {
    inject(A2uiRendererService).processMessages([
      surface(
        { ...bound, children: ['card'] },
        { nodes: { a: { label: 'A' }, b: { slot: 'card', label: 'In place of a card' } } },
        [
          { id: 'card', component: 'Card', child: 'text' },
          { id: 'text', component: 'Text', text: 'In a card' },
        ],
      ),
    ]);
  }
}

it('renders a surface, with a label where a component of the basic catalog will be', async () => {
  const providers = [provideServerRendering(), provideWireloom(), provideA2UI({ catalogs: [flowCatalog()] })];
  const html = await renderApplication(
    (context: BootstrapContext) => bootstrapApplication(Answer, { providers }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  expect(html).toContain('data-id="a"');
  expect(html).toContain('In place of a card');
  expect(html).not.toContain('In a card');
});

it('renders nothing of a surface whose outermost component is one of the basic catalog', async () => {
  // This is the renderer's doing. When it fails, the renderer can do more, and the guide should say so.
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  @Component({
    selector: 'app-root',
    imports: [SurfaceComponent],
    template: `<a2ui-surface surfaceId="s" />`,
    encapsulation: ViewEncapsulation.None,
  })
  class Column {
    constructor() {
      const flow = { id: 'flow', component: 'Flow', nodes: { a: { label: 'A' } } };
      inject(A2uiRendererService).processMessages([
        {
          version: '1.0',
          createSurface: {
            surfaceId: 's',
            catalogId: flowCatalog().id,
            components: [{ id: 'root', component: 'Column', children: ['flow'] }, flow],
          },
        },
      ]);
    }
  }
  const providers = [provideServerRendering(), provideWireloom(), provideA2UI({ catalogs: [flowCatalog()] })];
  const html = await renderApplication(
    (context: BootstrapContext) => bootstrapApplication(Column, { providers }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  expect(html).not.toContain('data-id="a"');
  expect(html).toContain('<a2ui-surface');
  expect(error).toHaveBeenCalledTimes(1);
  error.mockRestore();
});
