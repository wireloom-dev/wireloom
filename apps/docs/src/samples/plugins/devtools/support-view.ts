import { Component, signal } from '@angular/core';
import { Wireloom, provideFlow, type Node } from '@wireloom/core';
import { Devtools, provideDevtools } from '@wireloom/devtools';

/** A page for your support team, where the tools are there in production, beside the flow. */
@Component({
  selector: 'app-support-view',
  imports: [Devtools, Wireloom],
  providers: [provideFlow(), provideDevtools()],
  template: `
    <aside><wl-devtools [open]="true" /></aside>
    <wire-loom [(nodes)]="nodes" />
  `,
})
export class SupportView {
  protected readonly nodes = signal<Node[]>([]);
}
