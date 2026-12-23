// The application: the same template for every backend.
import { PlatformLocation } from '@angular/common';
import {
  Component,
  inject,
  signal,
  viewChild,
  afterNextRender,
  ApplicationRef,
  provideZonelessChangeDetection,
  type ApplicationConfig,
  type Provider,
} from '@angular/core';
import { provideClientHydration } from '@angular/platform-browser';
import { installBench } from './bench-api';
import { generate } from './graph';
import { FlowView } from './flow/flow-view';

@Component({
  selector: 'spike-root',
  imports: [FlowView],
  template: `
    <spike-flow [nodes]="graph.nodes" [edges]="graph.edges" [lod]="lod" [(viewport)]="viewport">
      <ng-template #customEdge let-path="path">
        <svg:path class="line custom" stroke-dasharray="6 3" [attr.d]="path" />
      </ng-template>
    </spike-flow>
  `,
})
export class App {
  private readonly params = new URLSearchParams(inject(PlatformLocation).search);
  protected readonly graph = generate(Number(this.params.get('edges') ?? 0), Number(this.params.get('nodes') ?? 0));
  protected readonly lod = (this.params.get('lod') ?? 'dom') as 'dom' | 'hidden' | 'remove';
  protected readonly viewport = signal(this.graph.viewport);
  private readonly flow = viewChild.required(FlowView);

  constructor() {
    const app = inject(ApplicationRef);
    afterNextRender(() => installBench(app, this.flow(), this.viewport));
  }
}

export const appConfig = (layer: Provider): ApplicationConfig => ({
  providers: [provideZonelessChangeDetection(), provideClientHydration(), layer],
});
