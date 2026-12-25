import { SurfaceComponent } from '@a2ui/angular';
import { Component, inject, signal } from '@angular/core';
import { ScriptedAgent, provideScriptedAgent, surfaceId } from '../scripted-agent';

const parts = ['Collect', 'Clean', 'Train', 'Test', 'Report'];

/** A node and its edge at a time, then what has become of each. */
const script: readonly (readonly [string, unknown])[] = [
  ...parts.flatMap((label, index): [string, unknown][] => [
    [`/nodes/${label}`, { label }],
    ...(index > 0
      ? [[`/edges/${label}`, { source: parts[index - 1], target: label }] satisfies [string, unknown]]
      : []),
  ]),
  ...parts.map((label): [string, unknown] => [`/nodes/${label}/label`, `${label}: done`]),
];

/**
 * A diagram that grows while the agent writes. Each message changes one value of the data model, and only the node it
 * is about is written. You can move a node meanwhile: it stays where you put it, and the agent hears of it.
 */
@Component({
  selector: 'app-a2ui-stream',
  imports: [SurfaceComponent],
  providers: provideScriptedAgent(),
  template: `
    <header>
      <button type="button" [disabled]="isBusy()" (click)="play()">Let the agent write</button>
      <span role="status">{{ status() }}</span>
    </header>
    <a2ui-surface [surfaceId]="surfaceId" />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      font: 14px sans-serif;
      --wl-a2ui-flow-height: 100%;
    }
    header {
      display: flex;
      gap: 12px;
      padding: 8px;
    }
    a2ui-surface {
      display: block;
      flex: 1;
      min-height: 0;
    }
  `,
})
export default class A2uiStream {
  private readonly agent = inject(ScriptedAgent);
  protected readonly surfaceId = surfaceId;
  protected readonly isBusy = signal(false);
  protected readonly status = signal('');

  constructor() {
    this.agent.onAction(({ context }) => {
      const [node] = context['nodes'] as { id: string }[];
      if (node) this.status.set(`The agent knows where you have put ${node.id}.`);
    });
    this.agent.answer(
      [
        {
          id: 'root',
          component: 'Flow',
          direction: 'LR',
          nodes: { '@path': '/nodes' },
          edges: { '@path': '/edges' },
          positions: { '@path': '/positions' },
          onNodeMove: { event: { name: 'moved' } },
        },
      ],
      { nodes: {}, edges: {} },
    );
  }

  protected async play(): Promise<void> {
    this.isBusy.set(true);
    this.agent.update('/', { nodes: {}, edges: {} });
    this.status.set('The agent writes.');
    await this.agent.stream(script);
    this.status.set('The diagram is ready.');
    this.isBusy.set(false);
  }
}
