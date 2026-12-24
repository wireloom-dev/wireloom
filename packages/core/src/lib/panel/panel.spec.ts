import { Component, signal, viewChild } from '@angular/core';
import type { PanelPosition } from '@wireloom/kernel';
import { ElementRegistry, FlowProvider, WlFlow } from '@wireloom/primitives';
import { render, renderOnServer } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { Panel } from './index';

const positions: PanelPosition[] = [
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
  'center-left',
  'center-right',
];

@Component({
  selector: 'app-page',
  imports: [Panel, Wireloom],
  template: `
    <wire-loom>
      <wl-panel id="plain">plain</wl-panel>
      <wl-panel id="bound" class="mine" style="color: red" aria-label="Tools" [position]="position()"
        ><b>bound</b></wl-panel
      >
    </wire-loom>
  `,
})
class Page {
  readonly position = signal<PanelPosition>('top-left');
}

const classesOf = (element: Element) => [...element.classList].sort();

describe('<wl-panel>', () => {
  it('is at the top left by default', async () => {
    const { element } = await render(Page);
    expect(classesOf(element('#plain'))).toEqual(['angular-flow__panel', 'left', 'top']);
  });

  it.each(positions)('has the class of the panel and the two words of %s', async (position) => {
    const { component, element, fixture } = await render(Page);
    component.position.set(position);
    await fixture.whenStable();
    expect(classesOf(element('#bound'))).toEqual(['angular-flow__panel', 'mine', ...position.split('-')].sort());
  });

  it('keeps the attributes, the styles and the content of the application', async () => {
    const { element } = await render(Page);
    const panel = element('#bound');
    expect([panel.getAttribute('aria-label'), panel.style.color]).toEqual(['Tools', 'red']);
    expect(panel.innerHTML).toContain('<b>bound</b>');
  });

  it('is a panel for the input of the flow until it goes', async () => {
    @Component({
      imports: [Panel, WlFlow],
      template: `<div wlFlow>
        @if (shown()) {
          <wl-panel><button>x</button></wl-panel>
        }
      </div>`,
    })
    class Headless {
      readonly shown = signal(true);
      readonly registry = viewChild.required(WlFlow, { read: ElementRegistry });
    }
    const { component, element, fixture } = await render(Headless);
    const root = element('[wlFlow]');
    const path = [element('button'), element('wl-panel'), root];
    const part = () => component.registry().resolve(path, root).part;
    expect(part()).toEqual({ kind: 'panel' });
    component.shown.set(false);
    await fixture.whenStable();
    expect(part()).toEqual({ kind: 'root' });
  });

  it('can be beside a flow and on a page without one', async () => {
    @Component({
      imports: [FlowProvider, Panel],
      template: '<wl-panel>alone</wl-panel><wl-flow-provider><wl-panel>beside</wl-panel></wl-flow-provider>',
    })
    class Outside {}
    const { host } = await render(Outside);
    expect(host.textContent).toBe('alonebeside');
  });

  it('is in the HTML of the server at its place', async () => {
    const html = await renderOnServer(Page);
    const classes = /<wl-panel id="plain" class="([^"]*)">plain</.exec(html)?.[1];
    expect(classes?.split(' ').sort()).toEqual(['angular-flow__panel', 'left', 'top']);
    expect(html).toContain('<b>bound</b>');
  });
});
