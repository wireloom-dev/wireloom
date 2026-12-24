import { Component, signal, viewChild } from '@angular/core';
import type { Viewport } from '@wireloom/kernel';
import { FlowMeasurer, InputPipeline, ViewportState, type ViewportSource } from '../contracts';
import { provideFlowBehavior, provideWireloom, withDefaults } from '../config';
import { injectFlowRuntime } from '../scope';
import { optionDefaults } from '../state/options/option-defaults';
import { provideFake, render, renderOnServer } from '../testing-internal';
import { FLOW_INSTANCE, FLOW_OVERRIDES } from '../tokens';
import { outputNames } from './output-names';
import { WlFlow } from './wl-flow';

const heard: unknown[] = [];
const attached: string[] = [];
let source: ViewportSource | undefined;
let runtime: ReturnType<typeof injectFlowRuntime>;

@Component({
  imports: [WlFlow],
  providers: [
    provideWireloom(withDefaults({ maxZoom: 5, minZoom: 0.1 })),
    provideFlowBehavior(() => {
      runtime = injectFlowRuntime();
    }),
  ],
  template: `
    @if (shown()) {
      <div wlFlow [(viewport)]="viewport" [minZoom]="minZoom()" (paneClick)="hear($event)" #flow="wlFlow"></div>
    }
  `,
})
class Page {
  readonly shown = signal(true);
  readonly minZoom = signal<number | undefined>(0.3);
  readonly viewport = signal<Viewport>({ x: 1, y: 2, zoom: 1 });
  readonly flow = viewChild(WlFlow);
  hear(event: unknown): void {
    heard.push(event);
  }
}

const ending = (name: string) => () => {
  attached.push(`${name} ended`);
};

const fakes = {
  provide: FLOW_OVERRIDES,
  useValue: [
    provideFake(ViewportState, {
      initialized: signal(false),
      connect: (value) => {
        source = value;
        return ending('viewport');
      },
    }),
    provideFake(FlowMeasurer, {
      observeContainer: () => {
        attached.push('container');
        return ending('container');
      },
    }),
    provideFake(InputPipeline, {
      attach: () => {
        attached.push('input');
        return ending('input');
      },
      onTarget: () => () => undefined,
      onKey: () => () => undefined,
      onFocus: () => () => undefined,
    }),
  ],
};

describe('wlFlow', () => {
  beforeEach(() => {
    heard.length = 0;
    attached.length = 0;
  });

  it('feeds the options, with the defaults of the application behind its inputs', async () => {
    const { component, fixture } = await render(Page, [fakes]);
    const options = runtime.options;
    expect([options.get('minZoom')(), options.get('maxZoom')()]).toEqual([0.3, 5]);
    component.minZoom.set(undefined);
    await fixture.whenStable();
    expect(options.get('minZoom')()).toBe(0.1);
  });

  it('has an input for each option of the primitives', () => {
    const inputs = new Set(Object.keys((WlFlow as unknown as { ɵdir: { inputs: object } }).ɵdir.inputs));
    const kitOnly = Object.keys(optionDefaults).filter((name) => !inputs.has(name));
    expect(kitOnly).toMatchInlineSnapshot(`
      [
        "attributionPosition",
        "proOptions",
        "forceColorMode",
        "connectionLineStyle",
        "connectionLineContainerStyle",
        "connectionLineClass",
        "connectionLineMarkerStart",
        "connectionLineMarkerEnd",
      ]
    `);
  });

  it('forwards events and ends with its element', async () => {
    const { component, fixture } = await render(Page, [fakes]);
    const event = new MouseEvent('click');
    runtime.events.emit('paneClick', event);
    expect(heard).toEqual([event]);
    expect(attached).toEqual(['container', 'input']);
    component.shown.set(false);
    await fixture.whenStable();
    expect(attached.slice(2).sort()).toEqual(['container ended', 'input ended', 'viewport ended']);
  });

  it('binds the viewport both ways', async () => {
    const { component } = await render(Page, [fakes]);
    expect(source?.value()).toEqual({ x: 1, y: 2, zoom: 1 });
    source?.write({ x: 3, y: 4, zoom: 1 });
    expect(component.viewport()).toEqual({ x: 3, y: 4, zoom: 1 });
  });

  it('gives a template the instance', async () => {
    const { component } = await render(Page, [
      { provide: FLOW_OVERRIDES, useValue: [{ provide: FLOW_INSTANCE, useValue: 'the instance' }] },
    ]);
    expect(component.flow()?.instance).toBe('the instance');
  });

  it('attaches nothing on the server', async () => {
    expect(await renderOnServer(Page, [fakes])).toContain('class="wl-flow"');
    expect(attached).not.toContain('input');
  });
});

it('knows every output', () => {
  expect(new Set(outputNames).size).toBe(outputNames.length);
});
