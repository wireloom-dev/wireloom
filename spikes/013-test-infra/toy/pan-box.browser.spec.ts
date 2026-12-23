/// <reference types="@vitest/browser-playwright" />
// Component layer: a real Chromium, with input produced by the Playwright provider and never by
// `dispatchEvent`. Mouse and wheel go through `userEvent`; touch has no `userEvent` API, so it is
// sent through the DevTools protocol, as the upstream suite does.
import { inputBinding, outputBinding } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { cdp, userEvent } from 'vitest/browser';
import { PanBox } from './pan-box';

async function render() {
  const moved: string[] = [];
  const fixture = TestBed.createComponent<PanBox<string>>(PanBox, {
    bindings: [inputBinding('item', () => 'node'), outputBinding<string>('moved', (item) => moved.push(item))],
  });
  await fixture.whenStable();
  const surface = (fixture.nativeElement as HTMLElement).querySelector('.surface') as HTMLElement;
  return { fixture, box: fixture.componentInstance, surface, moved };
}

/** A point of the test frame in the coordinates of the page Playwright drives. */
function onPage(element: Element, x: number, y: number) {
  const box = element.getBoundingClientRect();
  const frame = window.frameElement as HTMLElement | null;
  const outer = frame?.getBoundingClientRect() ?? { left: 0, top: 0, width: window.innerWidth };
  const scale = frame ? outer.width / frame.offsetWidth : 1;
  return { x: outer.left + (box.left + x) * scale, y: outer.top + (box.top + y) * scale, scale };
}

describe('PanBox', () => {
  it('pans with a real mouse drag', async () => {
    const { box, surface, moved } = await render();
    await userEvent.dragAndDrop(surface, surface, {
      sourcePosition: { x: 20, y: 20 },
      targetPosition: { x: 70, y: 50 },
    });
    await expect.poll(() => box.offset()).toEqual({ x: 50, y: 30 });
    expect(box.seen()).toContain('pointerdown:mouse:true');
    expect(moved).toEqual(['node']);
  });

  it('zooms with a real wheel', async () => {
    const { box, surface } = await render();
    await userEvent.wheel(surface, { delta: { y: -100 } });
    await expect.poll(() => box.zoom()).toBeGreaterThan(1);
    expect(box.seen()).toContain('wheel:wheel:true');
  });

  it('pans with a real touch drag', async () => {
    const { box, surface } = await render();
    const from = onPage(surface, 20, 20);
    const session = cdp();
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', step: number) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: from.x + step * from.scale, y: from.y + step * from.scale }],
      });
    await touch('touchStart', 0);
    await touch('touchMove', 20);
    await touch('touchMove', 40);
    await touch('touchEnd', 40);
    await expect.poll(() => box.seen()).toContain('pointerdown:touch:true');
    await expect.poll(() => Math.round(box.offset().x)).toBe(40);
  });
});
