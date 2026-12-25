import { NgComponentOutlet } from '@angular/common';
import { Component, input, type Type } from '@angular/core';
import { Code } from './code';
import type { Block } from './content';
import { InlineText } from './inline';

/** The blocks of a guide. */
@Component({
  selector: 'app-blocks',
  imports: [Code, InlineText, NgComponentOutlet],
  template: `
    @for (block of blocks(); track $index) {
      @switch (block.kind) {
        @case ('heading') {
          @switch (block.level) {
            @case (1) {
              <h1 [id]="block.id"><app-inline [parts]="block.text" /></h1>
            }
            @case (2) {
              <h2 [id]="block.id">
                <app-inline [parts]="block.text" />
                <a class="anchor" [href]="here() + '#' + block.id"><span class="hidden">Link to this section</span></a>
              </h2>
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
          <div class="table" tabindex="0" role="region" [attr.aria-label]="'Table ' + ($index + 1)"><table>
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
          </table></div>
        }
        @case ('code') {
          <app-code [text]="block.text" [language]="block.lang" />
        }
        @case ('sample') {
          <app-code [text]="block.text" />
        }
        @case ('example') {
          <div class="example">
            <ng-container [ngComponentOutlet]="examples()[block.name] ?? null" />
          </div>
          <details>
            <summary>Source: {{ block.file }}</summary>
            <app-code [text]="block.text" />
          </details>
        }
      }
    }
  `,
})
export class Blocks {
  readonly blocks = input.required<Block[]>();
  readonly examples = input<Record<string, Type<unknown>>>({});
  /** The address of the page from the base of the site. */
  readonly here = input('');
}
