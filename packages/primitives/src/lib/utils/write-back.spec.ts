import { ApplicationRef, Directive, ErrorHandler, PLATFORM_ID, computed, effect, model, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WriteBack } from './write-back';

@Directive()
class Headless {
  readonly nodes = model<unknown[]>();
}
/** An array of the application that comes in through a template: the flow can read it, not write it. */
const throughTemplate = { value: computed(() => []) };

function create({ platform = 'browser' } = {}) {
  const reported: unknown[] = [];
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_ID, useValue: platform },
      { provide: ErrorHandler, useValue: { handleError: (error: unknown) => reported.push(error) } },
    ],
  });
  const arrays = TestBed.inject(WriteBack);
  const tick = vi.spyOn(TestBed.inject(ApplicationRef), 'tick');
  return { arrays, tick, reported };
}

describe('letting the arrays of the application come in', () => {
  it('renders only for an array that comes through a template, and as long as it is bound', () => {
    const { arrays, tick } = create();
    expect(arrays.arrive()).toBe(true);
    arrays.bind({ value: signal([]) });
    expect(arrays.arrive()).toBe(true);
    expect(tick).not.toHaveBeenCalled();
    const unbind = arrays.bind(throughTemplate);
    expect(arrays.arrive()).toBe(true);
    expect(tick).toHaveBeenCalled();
    unbind();
    tick.mockClear();
    arrays.arrive();
    expect(tick).not.toHaveBeenCalled();
  });

  it('renders for a model(), which can be written but comes through a template all the same', () => {
    const { arrays, tick } = create();
    arrays.bind({ value: TestBed.runInInjectionContext(() => new Headless()).nodes });
    arrays.arrive();
    expect(tick).toHaveBeenCalled();
  });

  it('never renders on the server, nor while a transaction is put together', () => {
    const server = create({ platform: 'server' });
    server.arrays.bind(throughTemplate);
    expect(server.arrays.arrive()).toBe(true);
    expect(server.tick).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    const { arrays, tick } = create();
    arrays.bind(throughTemplate);
    arrays.hold();
    expect(arrays.arrive()).toBe(true);
    expect(tick).not.toHaveBeenCalled();
  });

  it('reports an error of the application, and goes on', () => {
    const { arrays, tick, reported } = create();
    arrays.bind(throughTemplate);
    const error = new Error('in a template');
    tick.mockImplementation(() => {
      throw error;
    });
    const written = vi.fn();
    arrays.write(written);
    expect(new Set(reported)).toEqual(new Set([error]));
    expect(written).toHaveBeenCalledTimes(1);
  });

  it('stops before Angular takes it for an endless loop, until the next task', async () => {
    const { arrays, tick } = create();
    arrays.bind(throughTemplate);
    const answers = Array.from({ length: 60 }, () => arrays.arrive());
    expect(answers.lastIndexOf(true)).toBe(39);
    expect(answers.indexOf(false)).toBe(40);
    // Each of them once, and one more that ends the microtask of Angular.
    expect(tick).toHaveBeenCalledTimes(41);
    await vi.waitFor(() => {
      expect(arrays.arrive()).toBe(true);
    });
  });
});

describe('writing arrays back', () => {
  it('waits for the end of a render that runs, and writes each array once', () => {
    const { arrays, reported } = create();
    arrays.bind(throughTemplate);
    const log: string[] = [];
    const [nodes, edges] = [() => log.push('nodes'), () => log.push('edges')];
    TestBed.runInInjectionContext(() =>
      effect(() => {
        arrays.hold();
        arrays.write(nodes);
        arrays.write(edges);
        arrays.release();
        arrays.write(nodes);
        log.push('effect');
      }),
    );
    TestBed.tick();
    expect(log).toEqual(['effect', 'nodes', 'edges']);
    expect(reported).toEqual([]);
  });

  it('lets the arrays come in again before the second one, whose first hearer may have written', () => {
    const { arrays, tick } = create();
    arrays.bind(throughTemplate);
    const log: string[] = [];
    tick.mockImplementation(() => log.push('render'));
    const arrived = arrays.arrive();
    arrays.hold();
    arrays.write(() => log.push('nodes'));
    arrays.write(() => log.push('edges'));
    arrays.release(arrived);
    expect(log).toEqual(['render', 'render', 'nodes', 'render', 'edges']);
  });

  it('does not write an array twice that was written while the arrays came in', () => {
    const { arrays, tick } = create();
    arrays.bind(throughTemplate);
    const written = vi.fn();
    tick.mockImplementationOnce(() => {
      arrays.write(written);
    });
    arrays.write(written);
    expect(written).toHaveBeenCalledTimes(1);
  });

  it('waits for the outer one of two transactions', () => {
    const { arrays, tick } = create();
    arrays.bind(throughTemplate);
    const written = vi.fn();
    arrays.hold();
    arrays.hold();
    arrays.write(written);
    arrays.release();
    expect(tick).not.toHaveBeenCalled();
    expect(written).not.toHaveBeenCalled();
    arrays.release();
    expect(written).toHaveBeenCalledTimes(1);
  });
});
