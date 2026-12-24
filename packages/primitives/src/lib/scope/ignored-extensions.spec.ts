import { Component, Directive } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LinearIndex } from '@wireloom/kernel';
import { provideNodeBehavior, provideWireloom, withDragModifiers, withSpatialIndex } from '../config';
import { WlFlow } from '../flow';
import { FlowProvider } from './flow-provider';

@Directive({ selector: '[appSnap]', providers: [provideWireloom(withDragModifiers((positions) => positions))] })
class Snap {}
@Directive({ selector: '[appIndex]', providers: [provideWireloom(withSpatialIndex(() => new LinearIndex()))] })
class Index {}
@Directive({ selector: '[appNodes]', providers: [provideNodeBehavior(() => undefined)] })
class Nodes {}

@Component({
  imports: [FlowProvider, Index, Nodes, Snap, WlFlow],
  template: '<wl-flow-provider><div wlFlow appIndex appNodes appSnap></div></wl-flow-provider>',
})
class Inside {}
@Component({
  imports: [FlowProvider, Index, Nodes, Snap, WlFlow],
  template: '<wl-flow-provider appIndex appNodes appSnap><div wlFlow></div></wl-flow-provider>',
})
class OnProvider {}
@Component({ imports: [Index, Snap, WlFlow], template: '<div wlFlow appIndex appSnap></div>' })
class Alone {}

describe('extensions a flow does not see', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('are named when a directive on the flow provides them inside <wl-flow-provider>', async () => {
    await TestBed.createComponent(Inside).whenStable();
    const said = vi.mocked(console.warn).mock.calls.map(([line]) => String(line));
    expect(said).toHaveLength(2);
    expect(said[0]).toMatch(/ignored-extension: .*provides drag modifiers.* on <wl-flow-provider>\.$/);
    expect(said[1]).toContain('provides spatial index');
  });

  it.each([OnProvider, Alone])('are no problem anywhere else', async (page) => {
    await TestBed.createComponent(page).whenStable();
    expect(console.warn).not.toHaveBeenCalled();
  });
});
