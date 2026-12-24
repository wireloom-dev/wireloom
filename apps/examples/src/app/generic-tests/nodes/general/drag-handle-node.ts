import { Component } from '@angular/core';

@Component({
  selector: 'app-drag-handle-node',
  template: `<div class="drag-handle custom-drag-handle"></div>`,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100px;
      height: 50px;
      background: red;
    }
    .drag-handle {
      display: inline-block;
      width: 25px;
      height: 25px;
      background-color: green;
    }
  `,
})
export class DragHandleNode {}
