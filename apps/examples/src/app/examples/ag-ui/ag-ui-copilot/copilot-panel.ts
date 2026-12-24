import { Component, computed, signal } from '@angular/core';
import { injectAgUi } from '@wireloom/plugins/ag-ui';
import { textOf } from '../text-of';
import { runAgent, type Message } from './scripted-agent';

/** A conversation with the agent. It sends what the flow offers, and passes every event on to the flow. */
@Component({
  selector: 'app-copilot-panel',
  template: `
    @for (wish of wishes; track wish) {
      <button type="button" [disabled]="isBusy()" (click)="ask(wish)">{{ wish }}</button>
    }
    <button type="button" [disabled]="!isBusy()" (click)="stop()">Stop</button>
    <ol aria-label="Conversation" aria-live="polite">
      @for (message of shown(); track message.id) {
        <li [class]="message.role">{{ message.content }}</li>
      }
    </ol>
  `,
  styles: `
    :host {
      display: block;
      width: 240px;
      font-size: 12px;
    }
    button {
      display: block;
      width: 100%;
      margin-bottom: 4px;
    }
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .user {
      font-weight: bold;
    }
  `,
})
export class CopilotPanel {
  private readonly agUi = injectAgUi();
  private readonly messages = signal<readonly Message[]>([]);
  private runs = 0;
  private readonly isStopped = signal(false);
  protected readonly wishes = ['What do I see?', 'Add a review step', 'Delete the drafts'];
  protected readonly isBusy = signal(false);
  /** The answers of the tools are for the agent. */
  protected readonly shown = computed(() => this.messages().filter(({ role }) => role !== 'tool'));

  protected async ask(content: string): Promise<void> {
    this.isBusy.set(true);
    this.isStopped.set(false);
    this.add({ id: `user-${String(this.runs)}`, role: 'user', content });
    let answers: readonly Message[];
    do {
      answers = await this.run();
      answers.forEach((answer) => {
        this.add(answer);
      });
      // The agent gets the answers with the next run.
    } while (answers.length > 0 && !this.isStopped());
    this.isBusy.set(false);
  }

  protected stop(): void {
    this.isStopped.set(true);
    this.agUi.cancel();
  }

  private async run(): Promise<readonly Message[]> {
    const { tools, context, state } = this.agUi;
    this.runs += 1;
    const input = {
      runId: String(this.runs),
      messages: this.messages(),
      tools: tools(),
      context: context(),
      state: state(),
    };
    const answers: ReturnType<typeof this.agUi.handle>[] = [];
    for await (const event of runAgent(input)) {
      if (this.isStopped()) break;
      if (event.type === 'TEXT_MESSAGE_CONTENT') this.write(event.messageId ?? '', textOf(event.delta));
      // Not awaited: the answer to a call takes as long as the user needs to allow it.
      answers.push(this.agUi.handle(event));
    }
    return (await Promise.all(answers)).flat();
  }

  /** Adds a piece to what the agent says. */
  private write(id: string, piece: string): void {
    const known = this.messages().find((message) => message.id === id);
    if (!known) this.add({ id, role: 'assistant', content: piece });
    else {
      const longer = { ...known, content: known.content + piece };
      this.messages.update((messages) => messages.map((message) => (message === known ? longer : message)));
    }
  }

  private add(message: Message): void {
    this.messages.update((messages) => [...messages, message]);
  }
}
