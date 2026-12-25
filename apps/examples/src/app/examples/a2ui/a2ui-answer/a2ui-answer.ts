import { SurfaceComponent } from '@a2ui/angular';
import { Component, computed, inject } from '@angular/core';
import { ScriptedAgent, provideScriptedAgent, surfaceId } from '../scripted-agent';

/** What the agent has to say about the steps. */
const notes: Readonly<Record<string, string>> = {
  order: 'Orders come in through the shop and by mail.',
  stock: 'Stock is checked twice: here, and when the parcel is packed.',
  pack: 'Packing takes the longest, about four hours.',
  buy: 'What is missing is bought, which adds two days.',
  ship: 'The parcel leaves at five.',
};

/**
 * An answer that is a diagram. The agent has sent nodes and edges without a place, and asks to hear of the selection,
 * so you can ask back by pointing: select a step, with the mouse or with `Tab` and `Enter`.
 */
@Component({
  selector: 'app-a2ui-answer',
  imports: [SurfaceComponent],
  providers: provideScriptedAgent(),
  template: `
    <p><b>You:</b> How does an order get to the customer?</p>
    <p><b>Agent:</b> In these steps. Select one to hear more.</p>
    <a2ui-surface [surfaceId]="surfaceId" />
    <p role="status">{{ note() }}</p>
  `,
  styles: `
    :host {
      display: block;
      box-sizing: border-box;
      height: 100%;
      padding: 12px;
      overflow: auto;
      font: 14px sans-serif;
      --wl-a2ui-flow-height: 380px;
    }
  `,
})
export default class A2uiAnswer {
  private readonly agent = inject(ScriptedAgent);
  protected readonly surfaceId = surfaceId;
  protected readonly note = computed(() => {
    const chosen = this.agent.heard()?.context['nodeIds'];
    return Array.isArray(chosen) ? chosen.map((id) => notes[String(id)] ?? '').join(' ') : '';
  });

  constructor() {
    this.agent.answer(
      [
        {
          id: 'root',
          component: 'Flow',
          nodes: { '@path': '/nodes' },
          edges: { '@path': '/edges' },
          onSelectionChange: { event: { name: 'stepsSelected' } },
        },
      ],
      {
        nodes: {
          order: { label: 'Order' },
          stock: { label: 'In stock?' },
          pack: { label: 'Pack the parcel' },
          buy: { label: 'Buy what is missing' },
          ship: { label: 'Ship' },
        },
        edges: [
          { source: 'order', target: 'stock' },
          { source: 'stock', target: 'pack', label: 'yes' },
          { source: 'stock', target: 'buy', label: 'no' },
          { source: 'buy', target: 'pack' },
          { source: 'pack', target: 'ship' },
        ],
      },
    );
  }
}
