import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideWireloom, withClock } from '../config';
import { FlowClock } from '../contracts';
import { FakeClock, createFlowInjector, expectNotImplemented } from '../testing-internal';
import { BrowserClock, ManualClock, ServerClock } from './index';

describe('the clock of a flow', () => {
  it('is the one of the platform', () => {
    expect(createFlowInjector().get(FlowClock)).toBeInstanceOf(BrowserClock);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    expect(createFlowInjector().get(FlowClock)).toBeInstanceOf(ServerClock);
  });

  it('is the one of withClock() when there is one', () => {
    const clock = new FakeClock();
    TestBed.configureTestingModule({ providers: [provideWireloom(withClock(clock))] });
    expect(createFlowInjector().get(FlowClock)).toBe(clock);
  });

  it('stands still on the server', () => {
    const clock: FlowClock = new ServerClock();
    const never = () => {
      throw new Error('called');
    };
    clock.frame(never)();
    clock.timeout(never, 0)();
    expect(clock.now()).toBe(0);
  });

  it('is not built yet in the browser and for tests', () => {
    const manual = new ManualClock();
    expectNotImplemented('WP-105', [
      ...[new BrowserClock(), manual].flatMap((clock) => [
        () => clock.now(),
        () => clock.frame(() => undefined),
        () => clock.timeout(() => undefined, 1),
      ]),
      () => {
        manual.advance(1);
      },
      () => {
        manual.tick();
      },
    ]);
  });
});
