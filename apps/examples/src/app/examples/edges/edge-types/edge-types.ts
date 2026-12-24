import { Component, signal } from '@angular/core';
import { Panel, Wireloom } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { elements } from './elements';

/**
 * The five built-in edge types in every direction, between sides top and bottom and sides left and right. The
 * keys of the flow are its own: A and S draw a selection box, Shift adds to a selection, Backspace or Alt+D
 * delete, and Z zooms with the wheel.
 */
@Component({
  selector: 'app-edge-types',
  imports: [Background, Controls, MiniMap, Panel, Wireloom],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [minZoom]="0.2"
      selectionKeyCode="a+s"
      [multiSelectionKeyCode]="['ShiftLeft', 'ShiftRight']"
      [deleteKeyCode]="['AltLeft+KeyD', 'Backspace']"
      zoomActivationKeyCode="z"
      fitView
    >
      <wl-minimap />
      <wl-controls />
      <wl-background />
      <wl-panel position="top-left">{{ edges().length }} edges</wl-panel>
    </wire-loom>
  `,
})
export default class EdgeTypesExample {
  private readonly initial = elements();
  protected readonly nodes = signal(this.initial.nodes);
  protected readonly edges = signal(this.initial.edges);
}
