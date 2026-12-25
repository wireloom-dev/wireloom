import { SurfaceComponent } from '@a2ui/angular';
import { Component, inject } from '@angular/core';
import { dagreEngine } from '@wireloom/layout/dagre';
import { ScriptedAgent, provideScriptedAgent, surfaceId } from '../scripted-agent';

/** A card of the basic catalog, with a text from the data model and a button when there is something to do. */
const card = (id: string, button?: string): object[] => [
  { id, component: 'Card', child: `${id}_parts` },
  {
    id: `${id}_parts`,
    component: 'Column',
    children: [`${id}_title`, `${id}_state`, ...(button ? [`${id}_button`] : [])],
  },
  { id: `${id}_title`, component: 'Text', text: { '@path': `/steps/${id}/title` } },
  { id: `${id}_state`, component: 'Text', text: { '@path': `/steps/${id}/state` } },
  ...(button
    ? [
        {
          id: `${id}_button`,
          component: 'Button',
          child: `${id}_word`,
          action: { event: { name: 'approve', context: { step: id } } },
        },
        { id: `${id}_word`, component: 'Text', text: button },
      ]
    : []),
];

/**
 * Nodes with cards. Each node names a component of the surface, here a card of the basic catalog, and the agent
 * hears of a button inside a card as of any other. The layout is the one of dagre, with the sizes of the cards.
 */
@Component({
  selector: 'app-a2ui-cards',
  imports: [SurfaceComponent],
  providers: provideScriptedAgent({ layout: dagreEngine() }),
  template: `<a2ui-surface [surfaceId]="surfaceId" />`,
  styles: `
    :host {
      display: block;
      height: 100%;
      --wl-a2ui-flow-height: 100%;
    }
    a2ui-surface {
      display: block;
      height: 100%;
    }
  `,
})
export default class A2uiCards {
  protected readonly surfaceId = surfaceId;

  constructor() {
    const agent = inject(ScriptedAgent);
    agent.onAction(({ name, context }) => {
      if (name !== 'approve') return;
      agent.update(`/steps/${String(context['step'])}/state`, 'Approved');
      agent.update('/steps/publish/state', 'Runs now');
    });
    agent.answer(
      [
        {
          id: 'root',
          component: 'Flow',
          direction: 'LR',
          nodes: { '@path': '/nodes' },
          edges: { '@path': '/edges' },
          children: ['write', 'review', 'publish'],
        },
        ...card('write'),
        ...card('review', 'Approve'),
        ...card('publish'),
      ],
      {
        nodes: {
          write: { slot: 'write', label: 'Write the report' },
          review: { slot: 'review', label: 'Review' },
          publish: { slot: 'publish', label: 'Publish' },
        },
        edges: [
          { source: 'write', target: 'review' },
          { source: 'review', target: 'publish' },
        ],
        steps: {
          write: { title: 'Write the report', state: 'Done' },
          review: { title: 'Review', state: 'Waits for you' },
          publish: { title: 'Publish', state: 'Not yet' },
        },
      },
    );
  }
}
