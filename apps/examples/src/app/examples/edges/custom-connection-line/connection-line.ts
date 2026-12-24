import { Component, input } from '@angular/core';

/** A connection line of the application. Declared inputs get the values of the connection. */
@Component({
  selector: 'g[appConnectionLine]',
  template: `
    <svg:path
      class="animated"
      fill="none"
      stroke="#222"
      stroke-width="1.5"
      [attr.d]="
        'M' +
        fromX() +
        ',' +
        fromY() +
        ' C ' +
        fromX() +
        ' ' +
        toY() +
        ' ' +
        fromX() +
        ' ' +
        toY() +
        ' ' +
        toX() +
        ',' +
        toY()
      "
    />
    <svg:circle [attr.cx]="toX()" [attr.cy]="toY()" r="3" fill="#fff" stroke="#222" stroke-width="1.5" />
  `,
})
export class BentLine {
  readonly fromX = input.required<number>();
  readonly fromY = input.required<number>();
  readonly toX = input.required<number>();
  readonly toY = input.required<number>();
}
