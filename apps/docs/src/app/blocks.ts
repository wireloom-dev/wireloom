import { NgComponentOutlet } from '@angular/common';
import { Component, input, type Type } from '@angular/core';
import type { Block } from './content';
import { InlineText } from './inline';

/** The blocks of a guide. */
@Component({
  selector: 'app-blocks',
  imports: [InlineText, NgComponentOutlet],
  template: `
    @for (block of blocks(); track $index) {
      @switch (block.kind) {
        @case ('heading') {
          @switch (block.level) {
            @case (1) {
              <h1 [id]="block.id"><app-inline [parts]="block.text" /></h1>
            }
            @case (2) {
              <h2 [id]="block.id"><app-inline [parts]="block.text" /></h2>
            }
            @default {
              <h3 [id]="block.id"><app-inline [parts]="block.text" /></h3>
            }
          }
        }
        @case ('paragraph') {
          <p><app-inline [parts]="block.text" /></p>
        }
        @case ('list') {
          @if (block.ordered) {
            <ol>
              @for (item of block.items; track $index) {
                <li><app-inline [parts]="item" /></li>
              }
            </ol>
          } @else {
            <ul>
              @for (item of block.items; track $index) {
                <li><app-inline [parts]="item" /></li>
              }
            </ul>
          }
        }
        @case ('table') {
          <table>
            <thead>
              <tr>
                @for (cell of block.head; track $index) {
                  <th scope="col"><app-inline [parts]="cell" /></th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of block.rows; track $index) {
                <tr>
                  @for (cell of row; track $index) {
                    <td><app-inline [parts]="cell" /></td>
                  }
                </tr>
              }
            </tbody>
          </table>
        }
        @case ('code') {
          <pre tabindex="0"><code>{{ block.text }}</code></pre>
        }
        @case ('sample') {
          <pre tabindex="0"><code>{{ block.text }}</code></pre>
        }
        @case ('example') {
          <div class="example">
            <ng-container [ngComponentOutlet]="examples()[block.name] ?? null" />
          </div>
          <details>
            <summary>Source: {{ block.file }}</summary>
            <pre tabindex="0"><code>{{ block.text }}</code></pre>
          </details>
        }
      }
    }
  `,
})
export class Blocks {
  readonly blocks = input.required<Block[]>();
  readonly examples = input<Record<string, Type<unknown>>>({});
}
