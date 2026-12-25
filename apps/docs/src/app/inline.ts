import { NgTemplateOutlet } from '@angular/common';
import { Component, input } from '@angular/core';
import type { Inline } from './content';
import { siteLink } from './links';

/** A line of text with its marks. Everything is bound as text, so nothing in a guide can become markup. */
@Component({
  selector: 'app-inline',
  imports: [NgTemplateOutlet],
  template: `<ng-template #list let-parts
      >@for (part of parts; track $index) {@if (isText(part)) {{{ part }}} @else if ('code' in part) {<code>{{
        part.code
      }}</code>} @else if ('href' in part) {<a [href]="link(part.href)"><ng-container
          [ngTemplateOutlet]="list"
          [ngTemplateOutletContext]="{ $implicit: part.parts }" /></a>} @else {<strong><ng-container
          [ngTemplateOutlet]="list"
          [ngTemplateOutletContext]="{ $implicit: part.parts }" /></strong>}}</ng-template
    ><ng-container [ngTemplateOutlet]="list" [ngTemplateOutletContext]="{ $implicit: parts() }" />`,
})
export class InlineText {
  readonly parts = input.required<Inline[]>();

  protected readonly link = siteLink;

  protected isText(part: Inline): part is string {
    return typeof part === 'string';
  }
}
