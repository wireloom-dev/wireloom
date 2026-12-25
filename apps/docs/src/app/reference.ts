import { Component, input } from '@angular/core';
import { Code } from './code';
import type { ApiEntry } from './content';
import { InlineText } from './inline';

/** The reference of one entry point: every export, with what its TSDoc says. */
@Component({
  selector: 'app-reference',
  imports: [Code, InlineText],
  template: `
    <h1>{{ entry().specifier }}</h1>
    <p class="lead">{{ entry().symbols.length }} exports, written from the documentation in the code.</p>
    <ul class="index">
      @for (symbol of entry().symbols; track symbol.name) {
        <li>
          <a [href]="'reference/' + (symbol.from || entry().id) + '#' + symbol.name">{{ symbol.name }}</a>
        </li>
      }
    </ul>
    @for (symbol of entry().symbols; track symbol.name) {
      @if (!symbol.from) {
        <section [id]="symbol.name">
          <h2>
            {{ symbol.name }} <small>{{ symbol.kind }}</small>
          </h2>
          @for (paragraph of symbol.doc; track $index) {
            <p><app-inline [parts]="paragraph" /></p>
          }
          <app-code [text]="symbol.signature" />
          @for (tag of symbol.tags; track $index) {
            <div class="tag">
              <strong>&#64;{{ tag.name }}</strong>
              @for (paragraph of tag.text; track $index) {
                <span><app-inline [parts]="paragraph" /></span>
              }
            </div>
          }
          @if (symbol.members.length > 0) {
            <dl>
              @for (member of symbol.members; track member.name) {
                <dt>
                  <code>{{ member.name }}</code>
                </dt>
                <dd>
                  @for (paragraph of member.doc; track $index) {
                    <span><app-inline [parts]="paragraph" /> </span>
                  }
                </dd>
              }
            </dl>
          }
        </section>
      }
    }
  `,
})
export class Reference {
  readonly entry = input.required<ApiEntry>();
}
