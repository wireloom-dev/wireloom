// The developer tools in a real browser: real input over the panel, and the keyboard.
import { Component, ViewEncapsulation, signal, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Panel, Wireloom, type Node } from '@wireloom/core';
import { page, userEvent } from 'vitest/browser';
import { Graph } from './devtools-page.test-d';
import { Devtools } from './public-api';

const template = `<div style="width: 1000px; height: 700px">
  <wire-loom id="flow" [(nodes)]="nodes" [(edges)]="edges" [(viewport)]="viewport">
    <wl-panel position="top-right"><wl-devtools [(open)]="open" /></wl-panel>
  </wire-loom>
</div>`;

@Component({
  selector: 'app-root',
  imports: [Devtools, Panel, Wireloom],
  template,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page extends Graph {
  readonly viewport = signal({ x: 0, y: 0, zoom: 1 });
}

function get(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`There is no ${selector}.`);
  return found;
}
const tabs = () => [...document.querySelectorAll<HTMLButtonElement>('[role=tab]')];
const tab = (name: string): HTMLButtonElement => {
  const found = tabs().find((each) => each.textContent.trim() === name);
  if (!found) throw new Error(`There is no tab ${name}.`);
  return found;
};
const node = (id: string) => get(`.angular-flow__node[data-id="${id}"]`);
const shown = () => get('[role=tabpanel]').textContent.replace(/\s+/g, ' ').trim();

async function open(type: Type<Page>) {
  const fixture = TestBed.createComponent(type);
  document.body.append(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  await expect.poll(() => getComputedStyle(node('a')).visibility).toBe('visible');
  return fixture;
}

beforeEach(async () => {
  await page.viewport(1100, 800);
});
afterEach(() => {
  TestBed.resetTestingModule();
  document.body.replaceChildren();
});

describe('the pointer', () => {
  it('shows a real drag: its press, its gesture and one line in the log', async () => {
    await open(Page);
    await userEvent.click(tab('Input'));
    await userEvent.dragAndDrop(node('a'), get('.angular-flow__pane'), { targetPosition: { x: 200, y: 150 } });
    await expect.poll(shown).toContain('ends');
    expect(document.querySelectorAll('[role=tabpanel] li').length).toBe(1);
    expect(shown()).toContain('node a mouse button 0');
    expect(shown()).toContain('may ask: a-node-is-dragged');
    await userEvent.click(tab('Log'));
    await expect.poll(shown).toMatch(/node-drag by user .*committed · 1 node/);
    // The click on the tab was a press on the panel, not on the flow.
    await userEvent.click(tab('Input'));
    expect(document.querySelectorAll('[role=tabpanel] li').length).toBe(1);
  });

  it('works on the panel without moving the flow, and the wheel scrolls the list', async () => {
    const fixture = await open(Page);
    const { nodes, viewport } = fixture.componentInstance;
    nodes.set(
      Array.from({ length: 40 }, (_, index): Node => ({
        id: `n${String(index)}`,
        position: { x: 0, y: index * 60 },
        data: {},
      })),
    );
    await fixture.whenStable();
    const list = get('[role=tabpanel]');
    await userEvent.wheel(list, { delta: { y: 200 } });
    await expect.poll(() => list.scrollTop).toBeGreaterThan(0);
    await userEvent.dragAndDrop(list, get('.angular-flow__pane'), { targetPosition: { x: 300, y: 400 } });
    await userEvent.dblClick(get('[role=status]'));
    expect(viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it('measures the frames of the browser', async () => {
    await open(Page);
    await userEvent.click(tab('Performance'));
    await expect.poll(shown).toMatch(/Frames in a second ?[1-9]/);
    await userEvent.click(get('[role=tabpanel] input'));
    await expect.poll(() => get('[data-wl-devtools-overlay]').textContent).toMatch(/^[1-9]\d* fps/);
    const overlay = get('[data-wl-devtools-overlay]').getBoundingClientRect();
    const flow = get('wire-loom').getBoundingClientRect();
    expect(Math.abs(overlay.x + overlay.width / 2 - (flow.x + flow.width / 2))).toBeLessThan(2);
    // At the bottom: the panel is mostly at the top.
    expect(flow.bottom - overlay.bottom).toBeCloseTo(8, 0);
  });
});

describe('the look', () => {
  it('is a box with a background and the size its variables say, whatever the tab', async () => {
    await open(Page);
    const box = get('wl-devtools-workbench');
    expect(getComputedStyle(box).backgroundColor).toBe('rgb(255, 255, 255)');
    for (const { textContent } of tabs()) {
      await userEvent.click(tab(textContent.trim()));
      expect(box.getBoundingClientRect().width).toBe(380);
      expect(get('[role=tabpanel]').getBoundingClientRect().height).toBe(320);
    }
    get('wl-devtools').setAttribute(
      'style',
      '--wl-devtools-width: 300px; --wl-devtools-height: 200px; color-scheme: dark',
    );
    expect(box.getBoundingClientRect().width).toBe(300);
    expect(get('[role=tabpanel]').getBoundingClientRect().height).toBe(200);
    expect(getComputedStyle(box).backgroundColor).toBe('rgb(27, 30, 36)');
  });
});

describe('the keyboard', () => {
  it('goes through the tabs with the arrows, Home and End, and runs no key of the flow', async () => {
    const fixture = await open(Page);
    await userEvent.click(node('a'));
    get('wl-devtools button').focus();
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(tab('Nodes'));
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(tab('Edges'));
    expect(tab('Edges').getAttribute('aria-selected')).toBe('true');
    expect(tabs().map(({ tabIndex }) => tabIndex)).toEqual([-1, 0, -1, -1, -1, -1, -1]);
    await userEvent.keyboard('{Home}{ArrowLeft}');
    expect(document.activeElement).toBe(tab('Performance'));
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(tab('Nodes'));
    await userEvent.keyboard('{End}');
    expect(document.activeElement).toBe(tab('Performance'));
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(get('[role=tabpanel]'));
    expect(get('[role=tabpanel]').getAttribute('aria-labelledby')).toBe(tab('Performance').id);

    // The keys of the flow, with `a` selected.
    await userEvent.keyboard('{Backspace}{Delete}{ArrowDown}');
    const [first] = fixture.componentInstance.nodes();
    expect(first).toMatchObject({ id: 'a', position: { x: 0, y: 0 }, selected: true });
  });
});
