import { Component, signal, viewChild } from '@angular/core';
import type { ActivationKey } from '../types';
import { ManualClock } from '../clock';
import { InputPipeline, Keymap } from '../contracts';
import { WlFlow } from '../flow';
import { SampleDriver, fake, paneTarget, render, renderOnServer, targetOf } from '../testing-internal';
import { FLOW_OVERRIDES } from '../tokens';
import { WlPane } from './index';

const held = signal<readonly ActivationKey[]>([]);
const keymap = fake(Keymap, { isActive: (key) => () => held().includes(key) } as Partial<Keymap>);

@Component({
  selector: 'app-page',
  imports: [WlFlow, WlPane],
  template: `
    <div
      wlFlow
      [panOnDrag]="panOnDrag()"
      [selectionOnDrag]="selectionOnDrag()"
      [elementsSelectable]="elementsSelectable()"
      (paneClick)="told.push('click')"
      (paneContextMenu)="told.push('menu')"
      (paneMouseEnter)="told.push('enter')"
      (paneMouseMove)="told.push('move')"
      (paneMouseLeave)="told.push('leave')"
    >
      <main wlPane #pane="wlPane">
        {{ pane.draggable() }} {{ pane.dragging() }} {{ pane.selecting() }}
        <u>content of the application</u>
      </main>
      <aside>beside the pane</aside>
    </div>
  `,
  providers: [{ provide: FLOW_OVERRIDES, useFactory: () => [{ provide: Keymap, useValue: keymap }] }],
})
class Page {
  readonly panOnDrag = signal<boolean | number[]>(true);
  readonly selectionOnDrag = signal(false);
  readonly elementsSelectable = signal(true);
  readonly told: string[] = [];
  readonly pipeline = viewChild.required(WlFlow, { read: InputPipeline });
}

async function show() {
  held.set([]);
  const page = await render(Page);
  const state = async (): Promise<string> => {
    await page.fixture.whenStable();
    return page.element('main').firstChild?.textContent?.trim() ?? '';
  };
  const told = () => page.component.told.splice(0);
  return { ...page, state, told, driver: new SampleDriver(page.component.pipeline(), new ManualClock()) };
}

describe('wlPane', () => {
  it('knows what a drag on it does', async () => {
    const { component, element, state, driver } = await show();
    expect(await state()).toBe('true false false');
    expect(element('main').className).toBe('wl-pane');
    driver.down({ x: 0, y: 0 });
    driver.move({ x: 20, y: 0 });
    expect(await state()).toBe('true true false');
    driver.up();
    held.set(['selection']);
    expect(await state()).toBe('true false true');
    expect(element('main').className).toBe('wl-pane selection');
    held.set([]);
    component.selectionOnDrag.set(true);
    expect(await state()).toBe('true false false');
    component.panOnDrag.set([1, 2]);
    expect(await state()).toBe('false false true');
    held.set(['pan']);
    expect(await state()).toBe('true false false');
    component.panOnDrag.set([0]);
    held.set([]);
    expect(await state()).toBe('true false true');
  });

  it('tells of clicks and menus on itself only', async () => {
    const { element, told } = await show();
    const act = (selector: string): string[] => {
      element(selector).dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
      element(selector).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, composed: true, button: 2 }));
      return told();
    };
    expect([act('main'), act('u'), act('aside')]).toEqual([['click', 'menu'], [], []]);
  });

  it('tells of the pointer, but not while a selection can be drawn', async () => {
    const { component, driver, fixture, told } = await show();
    const visit = (): string[] => {
      driver.move({ x: 1, y: 1 }, paneTarget);
      driver.move({ x: 2, y: 2 }, targetOf({ kind: 'root' }));
      return told();
    };
    expect(visit()).toEqual(['enter', 'move', 'leave']);
    held.set(['selection']);
    expect(visit()).toEqual(['leave']);
    component.elementsSelectable.set(false);
    await fixture.whenStable();
    expect(visit()).toEqual(['enter', 'move', 'leave']);
  });

  it('is in the HTML of the server', async () => {
    held.set([]);
    expect(await renderOnServer(Page)).toMatch(/<main[^>]* class="wl-pane"/);
  });
});
