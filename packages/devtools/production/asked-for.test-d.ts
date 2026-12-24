// An application that asks for the developer tools in production.
import { Component, ViewEncapsulation, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { Wireloom, type Node } from '@wireloom/core';
import { Devtools, provideDevtools } from '@wireloom/devtools';

@Component({
  selector: 'app-root',
  imports: [Devtools, Wireloom],
  providers: [provideDevtools()],
  template: '<wire-loom [(nodes)]="nodes"><wl-devtools /></wire-loom>',
  encapsulation: ViewEncapsulation.None,
})
class App {
  protected readonly nodes = signal<Node[]>([]);
}

void bootstrapApplication(App);
