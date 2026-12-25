import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import { Panel, Wireloom, type Edge } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { Run } from './run';
import { StudioEdge, StudioStep, type StudioNode } from './studio-parts';

const step = (id: string, x: number, y: number, width: number, data: StudioNode['data']): StudioNode => ({
  id,
  type: 'studio',
  position: { x, y },
  width,
  data,
});

const wire = (source: string, target: string): Edge => ({ id: `${source}-${target}`, type: 'studio', source, target });

/** A studio for AI workflows: write a message, run it, and watch the steps work until a person has to decide. */
@Component({
  selector: 'app-agent-studio',
  imports: [Background, Controls, Panel, Wireloom],
  providers: [Run],
  template: `
    <div class="show agent-studio">
      <wire-loom
        fitView
        [fitViewOptions]="{ maxZoom: 1, padding: { top: '72px', right: '24px', bottom: '24px', left: '24px' } }"
        [minZoom]="0.2"
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="nodeTypes"
        [edgeTypes]="edgeTypes"
        [defaultEdgeOptions]="{ type: 'studio' }"
      >
        <wl-background />
        <wl-controls [showInteractive]="false" />
        <wl-panel position="top-left">
          <div class="bar">
            <button type="button" class="go" [disabled]="run.busy()" (click)="run.start()">
              {{ run.busy() ? 'Running' : run.finished() ? 'Run again' : 'Run' }}
            </button>
            <span>Answer a customer (played, no model is called)</span>
          </div>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrls: ['../showcase.css', './agent-studio.css'],
  encapsulation: ViewEncapsulation.None,
})
export default class AgentStudio {
  protected readonly run = inject(Run);
  protected readonly nodeTypes = { studio: StudioStep };
  protected readonly edgeTypes = { studio: StudioEdge };
  protected readonly nodes = signal<StudioNode[]>([
    step('message', 0, 0, 250, {
      title: 'Customer message',
      line: 'Starts the workflow',
      message: 'The app says my parcel was delivered, but it is not here.',
      out: 'bottom',
    }),
    step('sort', 0, 250, 250, {
      title: 'Sort the request',
      line: 'Picks the tools that can help',
      model: 'Small and fast',
      finding: 'A delivery problem',
      into: 'top',
      out: 'right',
    }),
    step('order', 340, 0, 230, {
      title: 'Find the order',
      line: 'Asks the shop',
      finding: 'Order 4182, at the depot',
      into: 'left',
      out: 'right',
    }),
    step('policy', 340, 262, 230, {
      title: 'Read the policy',
      line: 'Searches your documents',
      finding: 'Late parcels ship free',
      into: 'left',
      out: 'right',
    }),
    step('draft', 660, 60, 280, {
      title: 'Write the answer',
      line: 'With everything that was found',
      model: 'Large and careful',
      into: 'left',
      out: 'right',
    }),
    step('person', 1030, 130, 220, {
      title: 'Ask a person',
      line: 'Nothing is sent without a yes',
      person: true,
      into: 'left',
    }),
  ]);
  protected readonly edges = signal<Edge[]>([
    wire('message', 'sort'),
    wire('sort', 'order'),
    wire('sort', 'policy'),
    wire('order', 'draft'),
    wire('policy', 'draft'),
    wire('draft', 'person'),
  ]);
}
