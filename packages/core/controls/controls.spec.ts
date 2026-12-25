// The buttons of the controls and `<wl-control-button>` with the real states, in jsdom.
import { Component, inject, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { defaultAriaLabelConfig, type FitViewOptions, type Node, type PanelPosition } from '@wireloom/kernel';
import {
  ElementRegistry,
  FlowOptions,
  FlowProvider,
  NodesState,
  ViewportState,
  WlFlow,
  provideFlowCommand,
  provideWireloom,
  withCommands,
  withMessages,
  type FlowCommand,
} from '@wireloom/primitives';
import { render, renderOnServer, testNode } from '../../primitives/src/lib/testing-internal';
import { Wireloom } from '@wireloom/core';
import { ControlButton, Controls, WlControlsBefore } from './public-api';

let parts: { viewport: ViewportState; options: FlowOptions; registry: ElementRegistry; nodes: NodesState };

@Component({ selector: 'app-parts', template: '' })
class Parts {
  constructor() {
    parts = {
      viewport: inject(ViewportState),
      options: inject(FlowOptions),
      registry: inject(ElementRegistry),
      nodes: inject(NodesState),
    };
  }
}

@Component({
  selector: 'app-root',
  imports: [ControlButton, Controls, Parts, WlControlsBefore, Wireloom],
  template: `
    <wire-loom [nodes]="nodes()" width="800" height="600" [minZoom]="0.5" [maxZoom]="2">
      <app-parts />
      <wl-controls
        [showZoom]="showZoom()"
        [showFitView]="showFitView()"
        [showInteractive]="showInteractive()"
        [position]="position()"
        [orientation]="orientation()"
        [fitViewOptions]="fitViewOptions()"
        [ariaLabel]="ariaLabel()"
        (zoomIn)="events.push('zoomIn')"
        (zoomOut)="events.push('zoomOut')"
        (fitView)="events.push('fitView')"
        (interactiveChange)="events.push($event)"
      >
        @if (extra()) {
          <wl-control-button command="viewport.zoomTo" [commandInput]="{ zoom: 1.5 }" ariaLabel="Half again"
            >a</wl-control-button
          >
          <wl-control-button command="app.nothing">b</wl-control-button>
          <wl-control-button ariaLabel="Plain" [disabled]="disabled()" (click)="events.push('plain')"
            >c</wl-control-button
          >
        }
        @if (first()) {
          <wl-control-button wlControlsBefore ariaLabel="First">f</wl-control-button>
        }
      </wl-controls>
    </wire-loom>
  `,
})
class Page {
  readonly nodes = signal<Node[]>([testNode('a', 0, 0), testNode('b', 900, 700)]);
  readonly showZoom = signal(true);
  readonly showFitView = signal(true);
  readonly showInteractive = signal(true);
  readonly position = signal<PanelPosition>('bottom-left');
  readonly orientation = signal<'horizontal' | 'vertical'>('vertical');
  readonly fitViewOptions = signal<FitViewOptions | undefined>(undefined);
  readonly ariaLabel = signal<string | undefined>(undefined);
  readonly extra = signal(false);
  readonly first = signal(false);
  readonly disabled = signal(false);
  readonly events: (string | boolean)[] = [];
}

const names = ['zoomin', 'zoomout', 'fitview', 'interactive'] as const;

async function page(providers: Parameters<typeof render>[1] = []) {
  const rendered = await render(Page, providers);
  const { component, element, fixture, host } = rendered;
  const panel = () => element('wl-controls');
  const buttons = () => [...panel().querySelectorAll('button')];
  const button = (name: (typeof names)[number]) =>
    element(`.angular-flow__controls-${name}`) as unknown as HTMLButtonElement;
  const set = async (change: () => void) => {
    change();
    await fixture.whenStable();
  };
  const press = (name: (typeof names)[number]) =>
    set(() => {
      button(name).click();
    });
  const zoomTo = (zoom: number) =>
    set(() => {
      void parts.viewport.zoomTo(zoom);
    });
  const zoom = () => parts.viewport.viewport().zoom;
  return { ...rendered, component, host, panel, buttons, button, set, press, zoomTo, zoom };
}

const classes = (element: Element) => [...element.classList].sort();

describe('<wl-controls>', () => {
  it('has the four buttons of upstream, with their classes and names, in a named group', async () => {
    const { panel, buttons } = await page();
    expect(classes(panel())).toEqual(['angular-flow__controls', 'angular-flow__panel', 'bottom', 'left', 'vertical']);
    expect([panel().getAttribute('data-testid'), panel().getAttribute('role'), panel().ariaLabel]).toEqual([
      'wl__controls',
      'group',
      'Control Panel',
    ]);
    const keys = ['zoomIn', 'zoomOut', 'fitView', 'interactive'] as const;
    expect(
      buttons().map((button) => [
        button.type,
        button.className,
        button.getAttribute('aria-label'),
        button.title,
        button.querySelector('svg path') !== null,
      ]),
    ).toEqual(
      keys.map((key, index) => [
        'button',
        `angular-flow__controls-button angular-flow__controls-${names[index] ?? ''}`,
        defaultAriaLabelConfig[`controls.${key}.ariaLabel`],
        defaultAriaLabelConfig[`controls.${key}.ariaLabel`],
        true,
      ]),
    );
  });

  it('hides what it is told to hide', async () => {
    const { component, buttons, set } = await page();
    const shown = () => buttons().map((button) => button.classList[1]?.replace('angular-flow__controls-', ''));
    await set(() => {
      component.showZoom.set(false);
    });
    expect(shown()).toEqual(['fitview', 'interactive']);
    await set(() => {
      component.showZoom.set(true);
      component.showFitView.set(false);
    });
    expect(shown()).toEqual(['zoomin', 'zoomout', 'interactive']);
    await set(() => {
      component.showInteractive.set(false);
    });
    expect(shown()).toEqual(['zoomin', 'zoomout']);
  });

  it('is at its position, in its orientation, with the name it is given', async () => {
    const { component, panel, set } = await page();
    await set(() => {
      component.position.set('top-right');
      component.orientation.set('horizontal');
      component.ariaLabel.set('View');
    });
    expect(classes(panel())).toEqual(['angular-flow__controls', 'angular-flow__panel', 'horizontal', 'right', 'top']);
    expect(panel().ariaLabel).toBe('View');
  });

  it('takes its names from withMessages()', async () => {
    const { panel, button } = await page([
      provideWireloom(withMessages({ 'controls.ariaLabel': 'Steuerung', 'controls.zoomIn.ariaLabel': 'Vergrößern' })),
    ]);
    expect([panel().ariaLabel, button('zoomin').ariaLabel, button('zoomin').title]).toEqual([
      'Steuerung',
      'Vergrößern',
      'Vergrößern',
    ]);
    expect(button('zoomout').ariaLabel).toBe('Zoom Out');
  });

  it('zooms by one step, says so, and is disabled at the limits', async () => {
    const { component, button, press, zoomTo, zoom } = await page();
    await press('zoomin');
    expect(zoom()).toBeCloseTo(1.2);
    await press('zoomout');
    expect(zoom()).toBeCloseTo(1);
    expect(component.events).toEqual(['zoomIn', 'zoomOut']);
    await zoomTo(2);
    expect([button('zoomin').disabled, button('zoomout').disabled]).toEqual([true, false]);
    await zoomTo(0.5);
    expect([button('zoomin').disabled, button('zoomout').disabled]).toEqual([false, true]);
    await press('zoomout');
    expect(component.events.length).toBe(2);
  });

  it('tells the live region how large the flow is now', async () => {
    const { element, press, set } = await page([
      provideWireloom(withMessages({ 'controls.zoom.ariaLiveMessage': ({ zoom }) => `Größe ${zoom.toFixed(1)}` })),
    ]);
    const said = () => element('[aria-live]').textContent.trim();
    expect(said()).toBe('');
    await press('zoomin');
    await expect.poll(said).toBe('Größe 1.2');
    await press('zoomout');
    await expect.poll(said).toBe('Größe 1.0');
    await set(() => {
      parts.nodes.setMeasurements(['a', 'b'].map((id) => ({ id, dimensions: { width: 100, height: 40 } })));
    });
    await press('fitview');
    await expect.poll(said).toMatch(/^Größe 0\.\d$/);
  });

  it('fits the view with its options, says so, and needs a node', async () => {
    const { component, button, press, set } = await page();
    // There is no layout here, so the test says what was measured.
    await set(() => {
      parts.nodes.setMeasurements(['a', 'b'].map((id) => ({ id, dimensions: { width: 100, height: 40 } })));
    });
    await set(() => {
      component.fitViewOptions.set({ padding: '0px', nodes: [{ id: 'a' }], maxZoom: 1.5 });
    });
    await press('fitview');
    await vi.waitFor(() => {
      expect(parts.viewport.viewport()).toEqual({ x: 325, y: 270, zoom: 1.5 });
    });
    expect(component.events).toEqual(['fitView']);
    await set(() => {
      component.nodes.set([]);
    });
    expect(button('fitview').disabled).toBe(true);
  });

  it('come between content with wlControlsBefore and all other content, wherever that is written', async () => {
    const { component, buttons, set } = await page();
    await set(() => {
      component.extra.set(true);
      component.first.set(true);
    });
    const texts = buttons().map((each) => each.textContent.trim());
    expect(texts).toEqual(['f', '', '', '', '', 'a', 'b', 'c']);
    await set(() => {
      component.showZoom.set(false);
    });
    expect(buttons().map((each) => each.textContent.trim())).toEqual(['f', '', '', 'a', 'b', 'c']);
  });

  it('locks and unlocks dragging, connecting and selecting together', async () => {
    const { component, button, press } = await page();
    const state = () =>
      (['nodesDraggable', 'nodesConnectable', 'elementsSelectable'] as const).map((name) => parts.options.get(name)());
    const icon = () => button('interactive').querySelector('path')?.getAttribute('d') ?? '';
    const open = icon();
    const pressed = () => button('interactive').getAttribute('aria-pressed');
    expect(pressed()).toBe('true');
    await press('interactive');
    expect(pressed()).toBe('false');
    expect(state()).toEqual([false, false, false]);
    const closed = icon();
    expect(closed).not.toBe(open);
    await press('interactive');
    expect(state()).toEqual([true, true, true]);
    expect(icon()).toBe(open);
    expect(component.events).toEqual([false, true]);
  });

  it('shows the lock only when all three are off, and locks what is partly on', async () => {
    const { button, press, set } = await page();
    const icon = () => button('interactive').querySelector('path')?.getAttribute('d') ?? '';
    const open = icon();
    await set(() => {
      parts.options.setInteractivity({ nodesDraggable: false, nodesConnectable: false });
    });
    expect(icon()).toBe(open);
    await press('interactive');
    expect(parts.options.interactive()).toBe(false);
  });

  it('runs the commands, so an application that replaces one changes the button', async () => {
    const enabled = signal(true);
    const runs: unknown[] = [];
    const { component, button, press, set, zoom } = await page([
      provideWireloom(
        withCommands({
          id: 'viewport.zoomIn',
          execute: () => {
            runs.push('mine');
            return true;
          },
          canExecute: () => enabled(),
        }),
      ),
    ]);
    await press('zoomin');
    expect([runs, zoom(), component.events]).toEqual([['mine'], 1, ['zoomIn']]);
    await set(() => {
      enabled.set(false);
    });
    expect(button('zoomin').disabled).toBe(true);
  });

  it('does not run its view again while the viewport moves between the limits', async () => {
    const { fixture, set, zoomTo } = await page();
    const controls = fixture.debugElement.query(By.directive(Controls)).componentInstance as Controls;
    // The view reads the input each time it runs.
    const { showZoom } = controls;
    let runs = 0;
    Object.defineProperty(controls, 'showZoom', {
      value: () => {
        runs += 1;
        return showZoom();
      },
    });
    await set(() => {
      void parts.viewport.setViewport({ x: 30, y: 40, zoom: 1 });
    });
    await zoomTo(1.3);
    expect(runs).toBe(0);
    // The same count sees the view run at a limit.
    await zoomTo(2);
    expect(runs).toBeGreaterThan(0);
  });

  it('is a panel for the input of the flow', async () => {
    const { panel, element } = await page();
    const root = element('wire-loom');
    const path = [element('.angular-flow__controls-zoomin'), panel(), root];
    expect(parts.registry.resolve(path, root).part).toEqual({ kind: 'panel' });
  });

  it('works beside the flow, in its provider', async () => {
    @Component({
      imports: [Controls, FlowProvider, Parts, WlFlow],
      template: '<wl-flow-provider><div wlFlow></div><app-parts /><wl-controls /></wl-flow-provider>',
    })
    class Beside {}
    const { element, fixture } = await render(Beside);
    element('.angular-flow__controls-interactive').click();
    await fixture.whenStable();
    expect(parts.options.interactive()).toBe(false);
  });
});

describe('<wl-control-button>', () => {
  it('comes after the built-in buttons and runs its command with its input', async () => {
    const { component, buttons, set, zoom } = await page();
    await set(() => {
      component.extra.set(true);
    });
    expect(buttons().map((button) => button.textContent.trim())).toEqual(['', '', '', '', 'a', 'b', 'c']);
    expect(
      buttons()
        .slice(4)
        .map((button) => button.className),
    ).toEqual(Array.from({ length: 3 }, () => 'angular-flow__controls-button'));
    const [first] = buttons().slice(4);
    await set(() => {
      first?.click();
    });
    expect(zoom()).toBe(1.5);
    expect([first?.ariaLabel, first?.title]).toEqual(['Half again', 'Half again']);
  });

  it('puts its class and its style on the button', async () => {
    @Component({
      imports: [ControlButton],
      template: `<wl-control-button class="mine" style="width: 40px">a</wl-control-button
        ><wl-control-button class="mine" [class]="name()" [style]="{ backgroundColor: 'red', height: 30 }"
          >b</wl-control-button
        >`,
    })
    class Styled {
      readonly name = signal('one');
    }
    const { component, fixture, host } = await render(Styled);
    const [first, second] = host.querySelectorAll('button');
    expect(first?.className).toBe('angular-flow__controls-button mine');
    expect(first?.getAttribute('style')).toBe('width: 40px;');
    expect(second?.className).toBe('angular-flow__controls-button mine one');
    expect(second?.getAttribute('style')).toBe('background-color: red; height: 30px;');
    component.name.set('two');
    await fixture.whenStable();
    expect(second?.className).toBe('angular-flow__controls-button mine two');
  });

  it('is disabled while its command cannot run, or when it is told to', async () => {
    const { component, buttons, set } = await page();
    await set(() => {
      component.extra.set(true);
    });
    const [, unknown, plain] = buttons().slice(4);
    expect([unknown?.disabled, plain?.disabled]).toEqual([true, false]);
    await set(() => {
      plain?.click();
    });
    await set(() => {
      component.disabled.set(true);
    });
    plain?.click();
    expect(component.events).toEqual(['plain']);
    expect(plain?.disabled).toBe(true);
  });

  it('is named after its command unless it has a name', async () => {
    @Component({
      imports: [ControlButton, Controls, Wireloom],
      template: `<wire-loom
        ><wl-controls><wl-control-button command="viewport.zoomIn">+</wl-control-button></wl-controls></wire-loom
      >`,
    })
    class Titled {}
    const { element } = await render(Titled);
    const button = element('wl-control-button button');
    expect([button.ariaLabel, button.title]).toEqual(['Zoom in', 'Zoom in']);
  });

  it.each<[string, Partial<FlowCommand>, string]>([
    ['its title', { title: 'Save', tool: { title: 'Save for later', description: '', inputSchema: {} } }, 'Save'],
    ['the title for agents', { tool: { title: 'Save for later', description: '', inputSchema: {} } }, 'Save for later'],
  ])('is named after a command of the application by %s', async (_, fields, name) => {
    @Component({
      imports: [ControlButton, Controls, Wireloom],
      providers: [provideFlowCommand({ id: 'app.save', execute: () => undefined, ...fields })],
      template: `<wire-loom
        ><wl-controls><wl-control-button command="app.save">+</wl-control-button></wl-controls></wire-loom
      >`,
    })
    class Named {}
    const { element } = await render(Named);
    expect(element('wl-control-button button').ariaLabel).toBe(name);
  });

  it('is named after its command in the language of the application, unless it has a name', async () => {
    @Component({
      imports: [ControlButton, Controls, Wireloom],
      providers: [provideWireloom(withMessages({ 'command.selection.delete': 'Auswahl löschen' }))],
      template: `<wire-loom
        ><wl-controls>
          <wl-control-button command="selection.delete">x</wl-control-button>
          <wl-control-button command="selection.delete" ariaLabel="Weg damit">x</wl-control-button>
          <wl-control-button command="selection.clear">o</wl-control-button>
          <wl-control-button>?</wl-control-button>
        </wl-controls></wire-loom
      >`,
    })
    class Translated {}
    const { host } = await render(Translated);
    const names = [...host.querySelectorAll('wl-control-button button')].map((button) => button.getAttribute('title'));
    expect(names).toEqual(['Auswahl löschen', 'Weg damit', 'Clear the selection', null]);
  });

  it('outside a flow is a plain button, and disabled with a command', async () => {
    @Component({
      imports: [ControlButton],
      template: `<wl-control-button>a</wl-control-button
        ><wl-control-button command="viewport.zoomIn">b</wl-control-button>`,
    })
    class Outside {}
    const { host } = await render(Outside);
    const buttons = [...host.querySelectorAll('button')];
    expect(buttons.map((button) => [button.disabled, button.getAttribute('aria-label')])).toEqual([
      [false, null],
      [true, null],
    ]);
  });
});

@Component({
  selector: 'app-root',
  imports: [ControlButton, Controls, Wireloom],
  template: `<wire-loom [nodes]="nodes" [defaultViewport]="{ x: 0, y: 0, zoom: 2 }" [maxZoom]="2">
    <wl-controls position="top-right"><wl-control-button ariaLabel="Mine">m</wl-control-button></wl-controls>
  </wire-loom>`,
})
class ServerPage {
  readonly nodes: Node[] = [testNode('a', 0, 0)];
}

describe('<wl-controls> on the server', () => {
  it('is in the HTML with the disabled states of the first viewport, with nothing of a browser touched', async () => {
    const html = await renderOnServer(ServerPage);
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const panel = parsed.querySelector('wl-controls');
    expect(panel?.getAttribute('aria-label')).toBe('Control Panel');
    expect(
      [...(panel?.querySelectorAll('button') ?? [])].map((button) => [
        button.getAttribute('aria-label'),
        button.hasAttribute('disabled'),
      ]),
    ).toEqual([
      ['Zoom In', true],
      ['Zoom Out', false],
      ['Fit View', false],
      ['Toggle Interactivity', false],
      ['Mine', false],
    ]);
  });
});
