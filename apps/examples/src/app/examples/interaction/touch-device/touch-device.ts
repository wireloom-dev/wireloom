import { Component, signal } from '@angular/core';
import { Panel, Position, Wireloom, type Edge, type Node } from '@wireloom/core';

const sides = { sourcePosition: Position.Right, targetPosition: Position.Left };

/**
 * For fingers: large handles, and connecting with two taps (`connectOnClick`), where the handle of the first tap
 * pulses until the second. The events of both ways of connecting are written in the panel.
 */
@Component({
  selector: 'app-touch-device',
  imports: [Panel, Wireloom],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [connectOnClick]="connectOnClick()"
      (connectStart)="say('connect start')"
      (connectEnd)="say('connect end')"
      (clickConnectStart)="say('click connect start')"
      (clickConnectEnd)="say('click connect end')"
    >
      <wl-panel position="top-right">
        <label>
          <input type="checkbox" [checked]="connectOnClick()" (change)="connectOnClick.set(box.checked)" #box />
          connectOnClick
        </label>
        <output>{{ last() }}</output>
      </wl-panel>
    </wire-loom>
  `,
  styles: `
    output {
      display: block;
    }
    wire-loom ::ng-deep .angular-flow__handle {
      width: 20px;
      height: 20px;
      border-radius: 3px;
      background-color: #9f7aea;
    }
    @keyframes pulse {
      50% {
        scale: 1.2;
      }
    }
    @media (prefers-reduced-motion: no-preference) {
      wire-loom ::ng-deep .angular-flow__handle.clickconnecting {
        animation: pulse 1600ms infinite ease-in;
      }
    }
  `,
})
export default class TouchDevice {
  protected readonly connectOnClick = signal(true);
  protected readonly last = signal('Nothing yet');
  protected readonly nodes = signal<Node[]>([
    { id: '1', data: { label: 'Node 1' }, position: { x: 100, y: 100 }, ...sides },
    { id: '2', data: { label: 'Node 2' }, position: { x: 300, y: 100 }, ...sides },
  ]);
  protected readonly edges = signal<Edge[]>([]);

  protected say(what: string): void {
    this.last.set(what);
  }
}
