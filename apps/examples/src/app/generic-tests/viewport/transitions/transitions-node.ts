import { Component, signal } from '@angular/core';
import { injectFlow } from '@wireloom/core';

/** Long enough for a test to interrupt the transition halfway. */
const duration = 5000;

/** Starts transitions of the viewport and prints how each one ended. */
@Component({
  selector: 'app-transitions-node',
  template: `
    @for (transition of transitions; track transition.name) {
      <button type="button" class="nodrag" (click)="track(transition.name, transition.start)">
        {{ transition.name }}
      </button>
    }
    <div role="status">{{ status() }}</div>
  `,
  styles: ':host { display: flex; flex-direction: column; gap: 4px; padding: 8px; background: white; }',
})
export class TransitionsNode {
  private readonly flow = injectFlow();
  protected readonly status = signal('idle');

  protected readonly transitions: readonly { name: string; start: () => Promise<boolean> }[] = [
    { name: 'fit view', start: () => this.flow.fitView({ nodes: [{ id: 'target' }], duration }) },
    { name: 'set center', start: () => this.flow.setCenter(800, 600, { zoom: 2, duration }) },
    { name: 'zoom to', start: () => this.flow.zoomTo(2, { duration }) },
    { name: 'zoom in', start: () => this.flow.zoomIn({ duration }) },
    { name: 'set center briefly', start: () => this.flow.setCenter(800, 600, { zoom: 2, duration: 200 }) },
    { name: 'set center then set viewport', start: () => this.setCenterThenSetViewport() },
    { name: 'fit view twice', start: () => this.fitViewTwice() },
  ];

  protected async track(name: string, start: () => Promise<boolean>): Promise<void> {
    this.status.set(`${name}: pending`);
    const ended = await start();
    this.status.set(`${name}: ${ended ? 'ended' : 'interrupted'}`);
  }

  private setCenterThenSetViewport(): Promise<boolean> {
    const transition = this.flow.setCenter(800, 600, { zoom: 2, duration });
    void this.flow.setViewport({ x: 0, y: 0, zoom: 1 });
    return transition;
  }

  private fitViewTwice(): Promise<boolean> {
    const transition = this.flow.fitView({ nodes: [{ id: 'target' }], duration });
    setTimeout(() => void this.flow.fitView({ nodes: [{ id: 'transitions' }], duration: 2000 }), 500);
    return transition;
  }
}
