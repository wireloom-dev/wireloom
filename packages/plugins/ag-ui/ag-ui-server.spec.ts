import { Component, ViewEncapsulation, signal } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom, provideWireloom, type Node } from '@wireloom/core';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { injectAgUi } from './public-api';

@Component({
  selector: 'app-inside',
  template: `<p>{{ agUi.run.status() }}, {{ agUi.tools().length > 0 }}, {{ nodes().size }}</p>
    @for (entry of agUi.context(); track entry.description) {
      <i>{{ entry.value }}</i>
    }`,
  encapsulation: ViewEncapsulation.None,
})
class Inside {
  readonly agUi = injectAgUi();
  readonly nodes = this.agUi.run.nodes({ step: 'a' });
}

@Component({
  selector: 'app-root',
  imports: [Inside, Wireloom],
  template: `<wire-loom [(nodes)]="nodes"><app-inside /></wire-loom>`,
  providers: [provideWireloom(withAgentTools())],
  encapsulation: ViewEncapsulation.None,
})
class App {
  readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } }]);
}

it('renders on the server what is known before a run', async () => {
  const html = await renderApplication(
    (context: BootstrapContext) => bootstrapApplication(App, { providers: [provideServerRendering()] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  expect(html).toContain('data-id="a"');
  expect(html).toContain('<p>idle, true, 0</p>');
  expect(html).toContain('Nothing is selected.');
  expect(html).toContain('The view starts at x 0, y 0, at 100 % zoom.');
});
