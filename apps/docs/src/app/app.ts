import { Component, signal } from '@angular/core';

@Component({
  selector: 'app-root',
  template: `
    <h1>Wireloom documentation</h1>
    <button type="button" (click)="count.set(count() + 1)">Clicked {{ count() }}</button>
  `,
})
export class App {
  protected readonly count = signal(0);
}
