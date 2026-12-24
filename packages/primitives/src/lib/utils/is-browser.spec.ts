import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { injectIsBrowser, onServer } from './is-browser';

/** What the helpers say on a platform. The CLI has set `ngServerMode` to `false` for both. */
function on(platform: 'browser' | 'server') {
  TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: platform }] });
  const work = vi.fn();
  const isBrowser = TestBed.runInInjectionContext(() => {
    onServer(work);
    return injectIsBrowser();
  });
  return { isBrowser, worked: work.mock.calls.length };
}

describe('the platform', () => {
  it('is a browser, where nothing of the server runs', () => {
    expect(on('browser')).toEqual({ isBrowser: true, worked: 0 });
  });

  it('is a server, where that runs at once', () => {
    expect(on('server')).toEqual({ isBrowser: false, worked: 1 });
  });
});
