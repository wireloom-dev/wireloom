import { Component, effect, input, signal } from '@angular/core';
import { Panel, injectConnection, injectFlowCommands } from '@wireloom/core';

/** Counts down while a connection is made, and cancels it at zero with the command `connection.cancel`. */
@Component({
  selector: 'app-cancel-timer',
  imports: [Panel],
  template: `
    @if (remaining(); as seconds) {
      <wl-panel position="top-center">
        <output>The connection is canceled in {{ seconds }} seconds</output>
      </wl-panel>
    }
  `,
})
export class CancelTimer {
  readonly seconds = input(5);

  private readonly connecting = injectConnection((connection) => connection.inProgress);
  private readonly commands = injectFlowCommands();
  protected readonly remaining = signal(0);

  constructor() {
    // Runs only while a connection is made, which is only in a browser.
    effect((onCleanup) => {
      if (!this.connecting()) return;
      let left = this.seconds();
      this.remaining.set(left);
      const timer = setInterval(() => {
        this.remaining.set(--left);
        if (left === 0) void this.commands.execute('connection.cancel');
      }, 1000);
      onCleanup(() => {
        clearInterval(timer);
        this.remaining.set(0);
      });
    });
  }
}
