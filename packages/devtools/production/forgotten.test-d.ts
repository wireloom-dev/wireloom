// An application that has `<wl-devtools>` in its template and says nothing about production.
import { Component, ViewEncapsulation, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { Wireloom, type Node } from '@wireloom/core';
import { Devtools } from '@wireloom/devtools';

@Component({
  selector: 'app-root',
  imports: [Devtools, Wireloom],
  template: '<wire-loom [(nodes)]="nodes"><wl-devtools /></wire-loom>',
  encapsulation: ViewEncapsulation.None,
})
class App {
  protected readonly nodes = signal<Node[]>([]);
}

void bootstrapApplication(App);
