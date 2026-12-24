import { Component, ViewEncapsulation, signal } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom, type Node } from '@wireloom/core';
import { WlExport, injectExport, type FlowExport } from './public-api';

let refusal: Promise<string> | undefined;
let without: FlowExport | undefined;

@Component({ selector: 'app-inside', template: '', encapsulation: ViewEncapsulation.None })
class Inside {
  constructor() {
    refusal = injectExport()
      .toSvg()
      .then(
        () => 'none',
        (error: unknown) => String(error),
      );
  }
}
@Component({ selector: 'app-outside', template: '' })
class Outside {
  constructor() {
    without = injectExport();
  }
}

@Component({
  selector: 'app-root',
  imports: [Inside, Outside, WlExport, Wireloom],
  template: `<wire-loom wlExport [nodes]="nodes()"><app-inside /></wire-loom>
    <wire-loom id="other"><app-outside /></wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
class App {
  readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } }]);
}

it('does nothing on the server, and says why when it is asked', async () => {
  const html = await renderApplication(
    (context: BootstrapContext) => bootstrapApplication(App, { providers: [provideServerRendering()] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  expect(html).toContain('data-id="a"');
  expect(await refusal).toContain('A picture needs a browser');
  await expect(without?.toPng()).rejects.toThrow('The flow has no wlExport');
});
