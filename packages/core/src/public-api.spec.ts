import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

@Component({ template: '{{ count() }}' })
class Probe {
  readonly count = signal(0);
}

describe('Angular test project', () => {
  it('renders a signal write without zone.js', async () => {
    const fixture = TestBed.createComponent(Probe);
    fixture.componentInstance.count.set(1);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toBe('1');
    expect('Zone' in globalThis).toBe(false);
  });
});
