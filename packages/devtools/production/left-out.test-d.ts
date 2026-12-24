// An application that shows the developer tools in development only, as the guide says.
import { NgComponentOutlet } from '@angular/common';
import { Component, ViewEncapsulation, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { Wireloom, type Node } from '@wireloom/core';
import { Devtools } from '@wireloom/devtools';

declare const ngDevMode: unknown;

@Component({
  selector: 'app-root',
  imports: [NgComponentOutlet, Wireloom],
  template: '<wire-loom [(nodes)]="nodes"><ng-container [ngComponentOutlet]="devtools" /></wire-loom>',
  encapsulation: ViewEncapsulation.None,
})
class App {
  protected readonly nodes = signal<Node[]>([]);
  protected readonly devtools = ngDevMode ? Devtools : null;
}

void bootstrapApplication(App);
