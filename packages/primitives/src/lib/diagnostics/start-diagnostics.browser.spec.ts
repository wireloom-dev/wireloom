import { Component } from '@angular/core';
import { WlFlow } from '../flow';
import { render } from '../testing-internal';

@Component({ imports: [WlFlow], template: '<div wlFlow (flowError)="codes.push($event.code)"></div>' })
class Unstyled {
  readonly codes: string[] = [];
}

@Component({
  imports: [WlFlow],
  template: `
    <div wlFlow style="position: relative; width: 200px; height: 100px" (flowError)="codes.push($event.code)"></div>
  `,
})
class Styled {
  readonly codes: string[] = [];
}

describe('the checks of a flow that starts', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('report a container without a size and a missing stylesheet once each', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { component, fixture } = await render(Unstyled);
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(component.codes).toEqual(['004', '013']);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('say nothing about a flow that has both', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { component } = await render(Styled);
    expect(component.codes).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });
});
