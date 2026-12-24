import {
  Component,
  Injector,
  ViewContainerRef,
  ViewEncapsulation,
  inject,
  input,
  type ComponentRef,
} from '@angular/core';
import { WlPortal } from '@wireloom/primitives';

/** The line that is being drawn, in the viewport, so it lies where the pointer is at every zoom. */
@Component({
  selector: 'wl-drawn-line',
  imports: [WlPortal],
  template: `
    <svg
      *wlPortal="'viewport-front'"
      aria-hidden="true"
      width="1"
      height="1"
      style="position: absolute; overflow: visible; pointer-events: none"
    >
      <path
        [attr.class]="kind()"
        [attr.d]="d()"
        [attr.fill]="fill()"
        [attr.stroke]="stroke()"
        [attr.stroke-width]="width()"
        [attr.stroke-dasharray]="dash()"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  `,
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: none' },
})
export class DrawnLine {
  readonly kind = input('');
  readonly d = input('');
  readonly fill = input('none');
  readonly stroke = input('currentColor');
  readonly width = input(1);
  readonly dash = input<string | null>(null);
}

/** How a line looks. */
export interface LineLook {
  readonly kind: string;
  readonly fill?: string;
  readonly stroke: string;
  readonly width: number;
  readonly dash?: string;
}

/** A line on the screen for as long as somebody draws it. */
export interface Preview {
  draw(d: string): void;
  remove(): void;
}

/** Makes the preview of a gesture. A gesture runs in the browser only, so the server never has one. */
export function injectPreview(): (look: LineLook) => Preview {
  const container = inject(ViewContainerRef);
  const injector = inject(Injector);
  return (look) => {
    const line: ComponentRef<DrawnLine> = container.createComponent(DrawnLine, { injector });
    for (const [name, value] of Object.entries(look)) line.setInput(name, value);
    return {
      draw: (d) => {
        line.setInput('d', d);
      },
      remove: () => {
        line.destroy();
      },
    };
  };
}
