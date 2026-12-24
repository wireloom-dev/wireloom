// What the stubs of WP-150 promise until it replaces them. WP-150 deletes this file.
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideWireloom, withMessages } from '../config';
import { FlowAnnouncer, FlowOptions } from '../contracts';
import { createFlowInjector, expectNotImplemented } from '../testing-internal';

describe('stubs of accessibility', () => {
  it('knows the texts: of the option, of withMessages(), then the ones of upstream', () => {
    TestBed.configureTestingModule({
      providers: [
        provideWireloom(withMessages({ 'controls.ariaLabel': 'Leiste', 'controls.zoomIn.ariaLabel': 'Näher' })),
      ],
    });
    const injector = createFlowInjector();
    injector.get(FlowOptions).connect({ ariaLabelConfig: signal({ 'controls.ariaLabel': 'Barre' }) });
    const announcer = injector.get(FlowAnnouncer);
    expect(announcer.messages()['controls.ariaLabel']).toBe('Barre');
    expect(announcer.messages()['controls.zoomIn.ariaLabel']).toBe('Näher');
    expect(announcer.messages()['controls.zoomOut.ariaLabel']).toBe('Zoom Out');
    expect(announcer.message()).toBe('');
    expectNotImplemented('WP-150', [
      () => {
        announcer.announce('moved');
      },
    ]);
  });
});
