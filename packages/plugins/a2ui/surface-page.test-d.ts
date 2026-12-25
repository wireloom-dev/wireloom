import { A2uiRendererService, SurfaceComponent, provideA2UI } from '@a2ui/angular';
import { Component, ErrorHandler, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { flowCatalog, type FlowCatalogOptions } from './public-api';

export type Parts = Readonly<Record<string, unknown>>;

export interface Sent {
  readonly name: string;
  readonly context: Parts;
}

/** A surface with a flow, as an agent sends it. */
export const surface = (flow: Parts, dataModel: Parts = {}, others: readonly Parts[] = []) => ({
  version: '1.0',
  createSurface: {
    surfaceId: 's',
    catalogId: 'urn:wireloom:a2ui:flow:v1',
    components: [{ id: 'root', component: 'Flow', ...flow }, ...others],
    dataModel,
  },
});

export const bound = { nodes: { '@path': '/nodes' }, edges: { '@path': '/edges' } };
export const event = (name: string, context: Parts = {}) => ({ event: { name, context } });

@Component({
  imports: [SurfaceComponent],
  template: `<a2ui-surface surfaceId="s" />`,
  encapsulation: ViewEncapsulation.None,
})
class Page {}

/** Shows what a scripted agent sends. Nothing goes over a network. */
export async function open(message: ReturnType<typeof surface>, options?: FlowCatalogOptions) {
  const actions: Sent[] = [];
  const errors: unknown[] = [];
  const thrown: unknown[] = [];
  TestBed.configureTestingModule({
    providers: [
      provideWireloomTesting(),
      { provide: ErrorHandler, useValue: { handleError: (error: unknown) => thrown.push(error) } },
      provideA2UI({
        catalogs: [flowCatalog(options)],
        actionHandler: ({ name, context }) => {
          actions.push({ name, context });
        },
      }),
    ],
  });
  const renderer = TestBed.inject(A2uiRendererService);
  renderer.processMessages([message]);
  renderer.surfaceGroup.getSurface('s')?.onError.subscribe((error) => {
    errors.push(error);
  });
  const fixture = TestBed.createComponent(Page);
  await fixture.whenStable();
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  return {
    /** The agent takes the surface away. */
    remove: async (): Promise<void> => {
      renderer.processMessages([{ version: '1.0', deleteSurface: { surfaceId: 's' } }]);
      await fixture.whenStable();
    },
    actions,
    errors,
    thrown,
    fixture,
    flow,
    root: fixture.nativeElement as HTMLElement,
    data: (path: string): unknown => renderer.surfaceGroup.getSurface('s')?.dataModel.get(path),
    /** The agent changes the data model. */
    update: async (path: string, value?: unknown): Promise<void> => {
      renderer.processMessages([{ version: '1.0', updateDataModel: { surfaceId: 's', path, value } }]);
      await flow.settle();
    },
    /** The agent sends components again. */
    send: async (...components: readonly Parts[]): Promise<void> => {
      renderer.processMessages([{ version: '1.0', updateComponents: { surfaceId: 's', components } }]);
      await flow.settle();
    },
  };
}
