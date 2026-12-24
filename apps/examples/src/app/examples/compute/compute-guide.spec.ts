// The samples of docs/guides/plugins/compute.md, used as an application would, against the built packages.
import { TestBed } from '@angular/core/testing';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import { SiteMap } from '../../../../../docs/src/samples/plugins/compute/in-the-page';
import { NetworkMap } from '../../../../../docs/src/samples/plugins/compute/network-map';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('places the servers of a site without a worker', async () => {
  TestBed.configureTestingModule({ providers: [SiteMap] });
  const places = await TestBed.inject(SiteMap).place(['web', 'data', 'mail'], [['web', 'data']]);
  const distance = (one: string, two: string) => {
    const [a, b] = [places.get(one), places.get(two)];
    return Math.hypot((a?.x ?? NaN) - (b?.x ?? NaN), (a?.y ?? NaN) - (b?.y ?? NaN));
  };
  expect(distance('web', 'data')).toBeGreaterThan(150);
  expect(distance('web', 'data')).toBeLessThan(distance('web', 'mail'));
});

// jsdom has no workers. That the real one starts and answers is in e2e/examples/compute.spec.ts.
it('sends the graph of the flow to a worker of the application, and ends it with the flow', async () => {
  const made: unknown[] = [];
  const postMessage = vi.fn();
  const terminate = vi.fn();
  vi.stubGlobal(
    'Worker',
    class {
      readonly postMessage = postMessage;
      readonly terminate = terminate;
      readonly addEventListener = vi.fn();
      constructor(...given: unknown[]) {
        made.push(given[1]);
      }
    },
  );
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(NetworkMap);
  await FlowHarness.find(fixture).settle();
  expect(made).toEqual([]);
  (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
  await vi.waitFor(() => {
    expect(postMessage).toHaveBeenCalledTimes(1);
  });
  expect(made).toEqual([{ type: 'module' }]);
  fixture.destroy();
  expect(terminate).toHaveBeenCalled();
});
