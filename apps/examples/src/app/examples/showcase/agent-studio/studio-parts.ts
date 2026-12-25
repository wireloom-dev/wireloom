import { Component, computed, inject, input } from '@angular/core';
import {
  Handle,
  WlNoDrag,
  WlNoKey,
  getBezierPath,
  injectEdgeContext,
  injectFlow,
  type Node,
  type Position,
} from '@wireloom/core';
import { Run } from './run';

export type StudioNode = Node<
  {
    title: string;
    line: string;
    into?: Position;
    out?: Position;
    message?: string;
    model?: string;
    finding?: string;
    person?: boolean;
  },
  'studio'
>;

const WORDS = { idle: '', running: 'Working', waiting: 'Waits for you', done: 'Done' };

/** A step of the workflow. What it can do follows from its data; how far it is comes from the run. */
@Component({
  selector: 'app-studio-node',
  imports: [Handle, WlNoDrag, WlNoKey],
  template: `
    @if (data().into; as side) {
      <wl-handle type="target" [position]="side" />
    }
    <div class="card" [class]="status()">
      <header>
        <i></i>{{ data().title }}<small>{{ words[status()] }}</small>
      </header>
      <p>{{ data().line }}</p>
      @if (data().message !== undefined) {
        <textarea
          #message
          rows="3"
          aria-label="Message"
          wlNoDrag
          wlNoKey
          [value]="data().message"
          (change)="change({ message: message.value })"
        ></textarea>
      }
      @if (data().model; as model) {
        <select #choice aria-label="Model" wlNoDrag wlNoKey [value]="model" (change)="change({ model: choice.value })">
          <option>Small and fast</option>
          <option>Large and careful</option>
        </select>
      }
      @if (id() === 'draft') {
        <p class="answer" aria-live="polite">{{ run.answer() || 'The answer is written here.' }}</p>
      }
      @if (data().finding && status() === 'done') {
        <output>{{ data().finding }}</output>
      }
      @if (data().person) {
        <button type="button" class="go" wlNoDrag [disabled]="status() !== 'waiting'" (click)="run.approve()">
          {{ status() === 'done' ? 'Sent' : 'Approve and send' }}
        </button>
      }
    </div>
    @if (data().out; as side) {
      <wl-handle type="source" [position]="side" />
    }
  `,
})
export class StudioStep {
  readonly id = input.required<string>();
  readonly data = input.required<StudioNode['data']>();
  protected readonly run = inject(Run);
  private readonly flow = injectFlow<StudioNode>();
  protected readonly words = WORDS;
  protected readonly status = computed(() => this.run.of(this.id()));

  protected change(data: Partial<StudioNode['data']>): void {
    this.flow.updateNodeData(this.id(), data);
  }
}

/** An edge that lights up when its source has finished, with a light on the way while its target works. */
@Component({
  selector: 'g[appStudioEdge]',
  template: `
    <svg:path class="wire" [attr.d]="path()" />
    @if (lit()) {
      <svg:path class="wire glow" [attr.d]="path()" />
      <svg:path class="wire lit" [attr.d]="path()" />
    }
    @if (moving()) {
      <svg:path class="wire light" pathLength="100" [attr.d]="path()" />
    }
  `,
})
export class StudioEdge {
  private readonly edge = injectEdgeContext();
  private readonly run = inject(Run);

  protected readonly path = computed(() => getBezierPath(this.edge.endpoints())[0]);
  protected readonly lit = computed(() => this.run.of(this.edge.source()) === 'done');
  protected readonly moving = computed(() => this.run.of(this.edge.target()) === 'running');
}
