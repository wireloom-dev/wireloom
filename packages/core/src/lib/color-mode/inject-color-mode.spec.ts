import { Component, signal } from '@angular/core';
import type { ColorMode } from '@wireloom/kernel';
import { provideWireloom, withDefaults } from '@wireloom/primitives';
import { render, renderOnServer } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';

@Component({
  selector: 'app-page',
  imports: [Wireloom],
  template: '<wire-loom class="mine" [forceColorMode]="mode()" />',
})
class Page {
  readonly mode = signal<ColorMode | undefined>(undefined);
}

@Component({ selector: 'app-dark', imports: [Wireloom], template: '<wire-loom forceColorMode="dark" />' })
class Dark {}

describe('forceColorMode', () => {
  it('is a class on the flow, or nothing when the flow follows the page', async () => {
    const { component, element, fixture } = await render(Page);
    const flow = element('wire-loom');
    const forced = async (mode: ColorMode | undefined) => {
      component.mode.set(mode);
      await fixture.whenStable();
      expect(flow.hasAttribute('data-theme')).toBe(false);
      return [...flow.classList].sort();
    };
    const own = ['angular-flow', 'mine', 'wl-flow'];
    expect(await forced(undefined)).toEqual(own);
    expect(await forced('dark')).toEqual(['angular-flow', 'dark', 'mine', 'wl-flow']);
    expect(await forced('light')).toEqual(['angular-flow', 'light', 'mine', 'wl-flow']);
    expect(await forced(undefined)).toEqual(own);
  });

  it('can be a default of the application', async () => {
    const { element } = await render(Page, [provideWireloom(withDefaults({ forceColorMode: 'dark' }))]);
    expect(element('wire-loom').classList.contains('dark')).toBe(true);
  });

  it('is a style too, which stays when Angular writes the static classes again during hydration', async () => {
    const { component, element, fixture } = await render(Page);
    const { style } = element('wire-loom');
    expect(style.getPropertyValue('color-scheme')).toBe('');
    component.mode.set('dark');
    await fixture.whenStable();
    expect(style.getPropertyValue('color-scheme')).toBe('dark');
    component.mode.set(undefined);
    await fixture.whenStable();
    expect(style.getPropertyValue('color-scheme')).toBe('');
    expect(await renderOnServer(Dark)).toMatch(/<wire-loom[^>]* style="color-scheme: dark;?"/);
  });

  it('is in the HTML of the server', async () => {
    expect(await renderOnServer(Dark)).toMatch(/<wire-loom[^>]* class="[^"]*\bdark\b/);
    expect(await renderOnServer(Page)).not.toMatch(/<wire-loom[^>]* class="[^"]*\b(dark|light)\b/);
  });
});
