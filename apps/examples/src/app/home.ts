import { Component, signal } from '@angular/core';

@Component({
  selector: 'app-home',
  template: `
    <h1>Wireloom examples</h1>
    <button type="button" (click)="count.set(count() + 1)">Clicked {{ count() }}</button>
  `,
})
export class Home {
  protected readonly count = signal(0);
}
