import {
  A2uiRendererService,
  BasicCatalogBase,
  CatalogComponent,
  SurfaceComponent,
  createComponentImplementation,
  provideA2UI,
} from '@a2ui/angular';
import type { ComponentApi } from '@a2ui/web_core';
import { DynamicValueSchema } from '@a2ui/web_core/v1_0';
import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { z } from 'zod';

/*
 * What this package takes for granted of the renderer. When one of these fails after an update of the A2UI packages,
 * look at `a2ui-renderer.ts` first.
 */

const ProbeApi = { name: 'Probe', schema: z.object({ nodes: DynamicValueSchema }) } satisfies ComponentApi;

@Component({
  selector: 'app-probe',
  template: `{{ text() }}`,
  encapsulation: ViewEncapsulation.None,
})
class Probe extends CatalogComponent<typeof ProbeApi> {
  protected text(): string {
    return JSON.stringify(this.props().nodes?.value());
  }
}

const catalogId = 'https://example.com/probe.json';

async function open() {
  const catalog = new BasicCatalogBase({
    id: catalogId,
    extraComponents: [createComponentImplementation(ProbeApi, Probe)],
  });
  TestBed.configureTestingModule({ providers: [provideA2UI({ catalogs: [catalog] })] });
  const renderer = TestBed.inject(A2uiRendererService);
  renderer.processMessages([
    {
      version: '1.0',
      createSurface: {
        surfaceId: 's',
        catalogId,
        components: [{ id: 'root', component: 'Probe', nodes: { '@path': '/nodes' } }],
        dataModel: {
          nodes: [
            { id: 'a', label: 'A' },
            { id: 'b', label: 'B' },
          ],
        },
      },
    },
  ]);
  const fixture = TestBed.createComponent(SurfaceComponent);
  fixture.componentRef.setInput('surfaceId', 's');
  await fixture.whenStable();
  const update = async (path: string, value: unknown): Promise<void> => {
    renderer.processMessages([{ version: '1.0', updateDataModel: { surfaceId: 's', path, value } }]);
    await fixture.whenStable();
  };
  const data = (path: string): unknown => renderer.surfaceGroup.getSurface('s')?.dataModel.get(path);
  return { data, update, text: () => (fixture.nativeElement as HTMLElement).textContent.trim() };
}

describe('the renderer of A2UI', () => {
  it('resolves a bound value', async () => {
    const { text } = await open();
    expect(text()).toBe('[{"id":"a","label":"A"},{"id":"b","label":"B"}]');
  });

  /*
   * The reason why `a2ui-renderer.ts` reads the data model itself. When this fails, the renderer tells of changes below
   * a bound path, and `props()` may do. That such changes reach a flow is tested in `a2ui-renderer.spec.ts`.
   */
  it.each([
    ['an item', '/nodes/1', { id: 'b', label: 'New' }],
    ['a label of an item', '/nodes/1/label', 'New'],
  ])('does not tell a component about %s below a bound list, though the data model has it', async (_, path, value) => {
    const { text, data, update } = await open();
    await update(path, value);
    expect(data('/nodes/1')).toEqual({ id: 'b', label: 'New' });
    expect(text()).toContain('"label":"B"');
  });

  it('tells of a new list', async () => {
    const { text, update } = await open();
    await update('/nodes', []);
    expect(text()).toBe('[]');
  });
});
