import { Component, signal } from '@angular/core';
import type { PanelPosition } from '@wireloom/kernel';
import { provideWireloom, withDefaults, type ProOptions } from '@wireloom/primitives';
import { render, renderOnServer } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';

@Component({
  selector: 'app-page',
  imports: [Wireloom],
  template: '<wire-loom [attributionPosition]="position()" [proOptions]="pro()" />',
})
class Page {
  // Not bound to anything at first, as when an application leaves the inputs out.
  readonly position = signal<PanelPosition | undefined>(undefined);
  readonly pro = signal<ProOptions | undefined>(undefined);
}

const classesOf = (element: Element) => [...element.classList].sort();
const names = ['angular-flow__attribution', 'angular-flow__panel'];

describe('the attribution', () => {
  it('is a panel at the bottom right with a link to xyflow', async () => {
    const { element } = await render(Page);
    expect(classesOf(element('.angular-flow__attribution'))).toEqual([...names, 'bottom', 'right']);
    const link = element('.angular-flow__attribution > a');
    expect(link.textContent).toBe('xyflow');
    expect(Object.fromEntries([...link.attributes].map(({ name, value }) => [name, value]))).toEqual({
      href: 'https://github.com/xyflow/xyflow',
      target: '_blank',
      rel: 'noopener noreferrer',
      'aria-label': 'xyflow attribution',
    });
  });

  it.each<PanelPosition>([
    'top-left',
    'top-center',
    'top-right',
    'bottom-left',
    'bottom-center',
    'bottom-right',
    'center-left',
    'center-right',
  ])('goes to %s', async (position) => {
    const { component, element, fixture } = await render(Page);
    component.position.set(position);
    await fixture.whenStable();
    expect(classesOf(element('.angular-flow__attribution'))).toEqual([...names, ...position.split('-')].sort());
  });

  it('takes its place from the defaults of the application', async () => {
    const { element } = await render(Page, [provideWireloom(withDefaults({ attributionPosition: 'top-center' }))]);
    expect(classesOf(element('.angular-flow__attribution'))).toEqual([...names, 'center', 'top']);
  });

  it('is removed by hideAttribution only, and comes back', async () => {
    const { component, fixture, host } = await render(Page);
    const shown = async (pro: ProOptions) => {
      component.pro.set(pro);
      await fixture.whenStable();
      return host.querySelector('.angular-flow__attribution') !== null;
    };
    expect(await shown({ hideAttribution: true })).toBe(false);
    expect(await shown({ hideAttribution: false })).toBe(true);
    expect(await shown({ account: 'paid-pro' })).toBe(true);
  });

  it('is in the HTML of the server', async () => {
    const html = await renderOnServer(Page);
    expect(html).toMatch(/class="angular-flow__attribution angular-flow__panel bottom right"[^>]*><a /);
  });
});
