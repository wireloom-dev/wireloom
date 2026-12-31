import { Component, ElementRef, Injectable, afterRenderEffect, inject, signal, viewChild } from '@angular/core';
import type { FlowToolCall } from '@wireloom/primitives/agent-tools';

/** A call that waits for the user. */
interface Question {
  readonly call: FlowToolCall;
  readonly answer: (yes: boolean) => void;
}

/** The questions of agents. A page provides it, and gives `ask` to `withAgentTools({ confirm })`. */
@Injectable()
export class Questions {
  /** The question on the screen. */
  readonly current = signal<Question | undefined>(undefined);

  /**
   * Asks the user.
   *
   * @param call - what an agent wants to do
   * @returns whether it may. A second question answers the first one with no, and so does the end of the call
   */
  ask(call: FlowToolCall): Promise<boolean> {
    this.answer(false);
    return new Promise((answer) => {
      const question = { call, answer };
      this.current.set(question);
      call.signal.addEventListener('abort', () => {
        if (this.current() === question) this.answer(false);
      });
    });
  }

  answer(yes: boolean): void {
    this.current()?.answer(yes);
    this.current.set(undefined);
  }
}

/** The dialog for `Questions`. Escape is a no. */
@Component({
  selector: 'app-ask-user',
  template: `
    <dialog #dialog aria-labelledby="ask-user-question" (close)="questions.answer(dialog.returnValue === 'yes')">
      @if (questions.current(); as question) {
        <form method="dialog">
          <p id="ask-user-question">An agent wants to: {{ question.call.title }}</p>
          <pre>{{ input() }}</pre>
          <button value="yes">Allow</button>
          <button value="no" autofocus>Refuse</button>
        </form>
      }
    </dialog>
  `,
})
export class AskUser {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly questions = inject(Questions);

  constructor() {
    afterRenderEffect(() => {
      const dialog = this.dialog().nativeElement;
      const isAsked = this.questions.current() !== undefined;
      if (isAsked === dialog.open) return;
      if (isAsked) {
        dialog.returnValue = '';
        dialog.showModal();
      } else dialog.close();
    });
  }

  protected input(): string {
    const input = this.questions.current()?.call.input;
    // Code is easier to read as it is.
    if (typeof input === 'object' && input !== null && 'code' in input) return String(input.code);
    return JSON.stringify(input, null, 2);
  }
}
