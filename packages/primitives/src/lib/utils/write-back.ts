import {
  ApplicationRef,
  ErrorHandler,
  Injectable,
  Injector,
  PendingTasks,
  afterEveryRender,
  afterNextRender,
  inject,
  isWritableSignal,
} from '@angular/core';
import type { ArraySource, Unregister } from '../types';
import { injectIsBrowser } from './is-browser';

/** The code of the error of Angular for a render that is asked for while one runs. */
const RENDERING = 101;
/**
 * How often the application is rendered from here before the browser has had a task or a frame. In development
 * Angular takes 100 renders in a row for an endless loop.
 */
const MAX_RENDERS = 40;
/**
 * How many arrays are written back in one render. Each of them makes a round of it, because whoever hears of one may
 * write the next one, and after ten rounds Angular takes the render for an endless loop.
 */
const MAX_ROUNDS = 4;

/**
 * Decides when arrays are written back to the application, so that none of its own writes is lost.
 *
 * What the application writes to its array reaches the flow with the next render. Until then the flow has
 * the old array, and would replace the new one with what it makes of the old one. It cannot see the
 * signal behind a binding. So before the flow writes, the application is rendered (ADR-0031). No other file may.
 */
@Injectable({ providedIn: 'root' })
export class WriteBack {
  private readonly app = inject(ApplicationRef);
  private readonly errors = inject(ErrorHandler);
  private readonly injector = inject(Injector);
  private readonly tasks = inject(PendingTasks);

  /** How many arrays come through a template. */
  private bound = 0;
  /** What has to be written, in this order. */
  private readonly due = new Set<() => void>();
  /** What has to be told when the code that called the flow is through. */
  private readonly told = new Set<() => void>();
  /** How many transactions are being put together or applied, of one flow or of several, one inside the other. */
  private held = 0;
  private waiting = false;
  private settling = false;
  private rendering = false;
  private renders = 0;
  /** The arrays the render that runs has written back; infinite until the next one that may. */
  private rounds = 0;

  constructor() {
    // The server renders once, and no hook runs there. So nothing is ever counted.
    if (!injectIsBrowser()) {
      this.bound = NaN;
      return;
    }
    // In the first phase, before other hooks write.
    afterEveryRender({
      earlyRead: () => {
        this.rendered();
      },
    });
  }

  /** Counts an array in, unless its signal is the one of the application, which is never behind. */
  bind({ value }: Pick<ArraySource<unknown>, 'value'>): Unregister {
    // A `model()` can be written too, but it has the array of the application from a template. Only it is an output.
    const late = isWritableSignal(value) && !('subscribe' in value) ? 0 : 1;
    this.bound += late;
    return () => {
      this.bound -= late;
    };
  }

  /**
   * Lets the arrays come in that the application has written.
   *
   * @returns whether they are there. They are not while the application is being rendered, or when it has
   *   been rendered too often in one go.
   */
  arrive(): boolean {
    if (!this.bound || this.held > 0) return true;
    if (this.renders === MAX_RENDERS || !this.render()) return false;
    this.renders += 1;
    this.settle();
    return true;
  }

  /** @returns whether it could: not while a render runs. An error of the application is no reason not to go on. */
  private render(): boolean {
    const outer = this.rendering;
    this.rendering = true;
    try {
      this.app.tick();
    } catch (error) {
      if ((error as { code?: unknown }).code === RENDERING) return false;
      this.errors.handleError(error);
    } finally {
      this.rendering = outer;
    }
    return true;
  }

  /**
   * After a render Angular does the next one in a microtask, until a microtask has passed. Code that writes and
   * awaits in turns would never get out of that, and is taken for an endless loop. So what is written after this
   * render is rendered before the microtask that the second one starts, and the next turn begins afresh.
   */
  private settle(): void {
    if (this.settling) return;
    this.settling = true;
    // `whenStable()` waits for what is written and told after the next render.
    const done = this.tasks.add();
    queueMicrotask(() => {
      this.settling = false;
      this.render();
      // Asked for between two microtasks, a render has a task of its own, unless one from here comes before it.
      queueMicrotask(() => {
        this.askForRender();
        done();
      });
    });
    this.render();
  }

  /** Nothing is rendered or written back from here on: a transaction is put together or applied. */
  hold(): void {
    this.held += 1;
  }

  /**
   * Ends `hold()`, and writes back what has changed meanwhile.
   *
   * @param arrived - whether nobody could have written since the arrays came in
   */
  release(arrived = false): void {
    this.held -= 1;
    this.deliver(arrived);
  }

  /** Writes an array back: now, or once the transaction is applied. */
  write(array: () => void): void {
    this.due.add(array);
    this.deliver(false);
  }

  /**
   * Tells something after a render. A render from here is in the middle of what the application or a person
   * does, and that may change it once more, so then it is told after the next one of the browser.
   *
   * @param tell - looks at what there is to tell when it is called
   */
  tell(tell: () => void): void {
    if (this.rendering) this.told.add(tell);
    else tell();
  }

  private deliver(arrived: boolean): void {
    if (this.held > 0) return;
    for (const write of this.due) {
      if (!arrived && !this.arrive()) {
        this.goOn();
        return;
      }
      // Whoever hears of the first array may write the second one.
      arrived = false;
      // While the arrays came in, somebody else may have written this one.
      if (this.due.delete(write)) write();
    }
    this.rounds = 0;
  }

  /** Writes the rest later: in the next round of this render, or in another one when it has had enough of them. */
  private goOn(): void {
    if (this.rounds !== MAX_ROUNDS) {
      this.askForRender();
      return;
    }
    this.rounds = Infinity;
    const done = this.tasks.add();
    queueMicrotask(() => {
      this.rounds = 0;
      // Without it a render in which nothing has changed runs no hook.
      this.askForRender();
      this.arrive();
      done();
    });
  }

  /** Asks for a render of the browser. */
  private askForRender(): void {
    if (this.waiting || this.app.destroyed) return;
    this.waiting = true;
    afterNextRender(() => undefined, { injector: this.injector });
  }

  /** After a render everything the application has written is there. */
  private rendered(): void {
    this.waiting = false;
    if (this.rounds < MAX_ROUNDS) {
      this.rounds += 1;
      this.deliver(true);
    }
    if (this.rendering) return;
    // This one was not asked for here: the browser has had a task since.
    this.renders = 0;
    const told = [...this.told];
    this.told.clear();
    for (const tell of told) tell();
  }
}
