import { Component, reflectComponentType, signal, type Type } from '@angular/core';
import { initialConnection, type ConnectionState as ConnectionValue, type SelectionRect } from '@wireloom/kernel';
import { ConnectionState, FLOW_OVERRIDES, SelectionState, WlFlow } from '@wireloom/primitives';
import { fake, render, renderOnServer } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from './wireloom';

@Component({
  selector: 'app-page',
  imports: [Wireloom],
  template: '<wire-loom [proOptions]="{ hideAttribution: hide() }"><b>projected</b></wire-loom>',
})
class Page {
  readonly hide = signal(false);
}

/** The classes of the elements below the flow, indented by depth. */
function outline(element: Element, depth = 0): string[] {
  return [...element.children].flatMap((child) => [
    `${'  '.repeat(depth)}${(child.getAttribute('class') ?? child.tagName.toLowerCase()).replace(/angular-flow__/g, '')}`,
    ...outline(child, depth + 1),
  ]);
}

const names = (type: Type<unknown>, kind: 'inputs' | 'outputs') => {
  const mirror = reflectComponentType(type);
  const definition = (type as unknown as { ɵdir?: Record<string, Record<string, unknown>> }).ɵdir;
  return mirror ? mirror[kind].map((entry) => entry.templateName) : Object.keys(definition?.[kind] ?? {});
};

describe('<wire-loom>', () => {
  it('composes the parts in the order of upstream', async () => {
    const { element } = await render(Page);
    expect(outline(element('wire-loom'))).toEqual([
      'renderer container',
      '  wl-pane pane draggable',
      '    wl-viewport viewport xyflow__viewport container',
      '      viewport-back',
      '      wl-edge-layer edges',
      '      edgelabel-renderer',
      '      nodes container',
      '      viewport-portal',
      '  div',
      'b',
      'attribution panel bottom right',
      '  a',
      'div',
      '  div',
      '  div',
      '  div',
    ]);
  });

  it('forwards every input and output of wlFlow', () => {
    const [host] = (
      Wireloom as unknown as {
        ɵcmp: {
          hostDirectives: { directive: unknown; inputs: Record<string, string>; outputs: Record<string, string> }[];
        };
      }
    ).ɵcmp.hostDirectives;
    expect(host?.directive).toBe(WlFlow);
    expect(Object.keys(host?.inputs ?? {}).sort()).toEqual(names(WlFlow, 'inputs').sort());
    expect(Object.keys(host?.outputs ?? {}).sort()).toEqual(names(WlFlow, 'outputs').sort());
  });

  it('shows the connection line, the boxes and the attribution when they are needed', async () => {
    const connection = signal<ConnectionValue>(initialConnection);
    const rect = signal<SelectionRect | null>(null);
    const boxActive = signal(false);
    const { component, fixture, host } = await render(Page, [
      {
        provide: FLOW_OVERRIDES,
        useValue: [
          { provide: ConnectionState, useValue: fake(ConnectionState, { connection, ends: connection }) },
          {
            provide: SelectionState,
            useValue: fake(SelectionState, { rect, boxActive, setBoxActive: () => undefined }),
          },
        ],
      },
    ]);
    const shown = () =>
      ['connectionline', 'selection', 'nodesselection', 'attribution'].filter(
        (name) => host.querySelector(`.angular-flow__${name}`) !== null,
      );
    expect(shown()).toEqual(['attribution']);
    connection.set({ inProgress: true } as ConnectionValue);
    rect.set({ x: 0, y: 0, width: 1, height: 1 } as SelectionRect);
    boxActive.set(true);
    component.hide.set(true);
    await fixture.whenStable();
    expect(shown()).toEqual(['connectionline', 'selection', 'nodesselection']);
  });

  it('has the name the application gives it, or the one of the messages', async () => {
    @Component({
      imports: [Wireloom],
      template: `<wire-loom /><wire-loom aria-label="Orders" />
        <wire-loom [ariaLabelConfig]="{ 'flow.ariaLabel': 'Plan' }" />`,
    })
    class Named {}
    const { host } = await render(Named);
    expect([...host.querySelectorAll('[role="application"]')].map((flow) => flow.getAttribute('aria-label'))).toEqual([
      'Flow',
      'Orders',
      'Plan',
    ]);
  });

  it('renders on the server', async () => {
    const html = await renderOnServer(Page);
    expect(html).toContain('class="wl-flow angular-flow"');
    expect(html).toContain('<b>projected</b>');
  });
});
