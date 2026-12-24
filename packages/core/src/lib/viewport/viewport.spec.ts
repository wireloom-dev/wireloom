import { Component, signal } from '@angular/core';
import type { Viewport } from '@wireloom/kernel';
import { WlFlow } from '@wireloom/primitives';
import { render, renderOnServer } from '../../../../primitives/src/lib/testing-internal';
import { FlowRenderer } from './flow-renderer';
import { FlowViewport } from './flow-viewport';

@Component({
  selector: 'app-shell',
  imports: [FlowRenderer, FlowViewport, WlFlow],
  template: `
    <div wlFlow [(viewport)]="viewport">
      <div wlKitRenderer><div wlKitViewport>content</div></div>
    </div>
  `,
})
class Shell {
  readonly viewport = signal<Viewport>({ x: 5, y: 6, zoom: 0.5 });
}

describe('the viewport of the kit', () => {
  it('is wlViewport with the class names of upstream', async () => {
    const { component, element, fixture } = await render(Shell);
    expect([...element('[wlKitRenderer]').classList]).toEqual(['angular-flow__renderer', 'angular-flow__container']);
    const layer = element('[wlKitViewport]');
    expect([...layer.classList].sort()).toEqual(
      ['wl-viewport', 'angular-flow__viewport', 'xyflow__viewport', 'angular-flow__container'].sort(),
    );
    expect(layer.textContent).toBe('content');
    expect(layer.style.transform).toBe('translate(5px, 6px) scale(0.5)');
    component.viewport.set({ x: 1, y: 2, zoom: 2 });
    fixture.detectChanges();
    expect(layer.style.transform).toBe('translate(1px, 2px) scale(2)');
  });

  it('has its transform in the HTML of the server', async () => {
    expect(await renderOnServer(Shell)).toMatch(/style="transform: ?translate\(5px, 6px\) scale\(0\.5\);?"/);
  });
});
