// What the stubs of WP-120 promise until it replaces them. WP-120 deletes this file.
import { Component, signal } from '@angular/core';
import { WlFlow } from '@wireloom/primitives';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { EdgeTypeRegistry } from '../types/type-registry';
import { EdgeWrapper } from './edge-wrapper';
import {
  BaseEdge,
  BezierEdge,
  EdgeText,
  SimpleBezierEdge,
  SmoothStepEdge,
  StepEdge,
  StraightEdge,
  WlEdgeType,
} from './index';
import { MarkerDefinitions } from './marker-definitions';

@Component({
  imports: [
    BaseEdge,
    BezierEdge,
    EdgeText,
    EdgeWrapper,
    MarkerDefinitions,
    SimpleBezierEdge,
    SmoothStepEdge,
    StepEdge,
    StraightEdge,
    WlEdgeType,
    WlFlow,
  ],
  providers: [EdgeTypeRegistry],
  template: `
    <svg wlKitMarkers></svg>
    <svg wlFlow>
      <g wlKitEdge id="e"></g>
      <g wlBaseEdge path="M0,0" label="yes" [labelX]="1" [labelY]="1"></g>
      <g wlEdgeText [x]="1" [y]="1"></g>
      <g wlBezierEdge [sourceX]="0" [sourceY]="0" [targetX]="1" [targetY]="1" style="stroke: red"></g>
      <g wlSimpleBezierEdge [sourceX]="0" [sourceY]="0" [targetX]="1" [targetY]="1"></g>
      <g wlSmoothStepEdge [sourceX]="0" [sourceY]="0" [targetX]="1" [targetY]="1"></g>
      <g wlStepEdge [sourceX]="0" [sourceY]="0" [targetX]="1" [targetY]="1"></g>
      <g wlStraightEdge [sourceX]="0" [sourceY]="0" [targetX]="1" [targetY]="1"></g>
    </svg>
    @if (shown()) {
      <ng-template wlEdgeType="link" />
    }
  `,
})
class Page {
  readonly shown = signal(true);
}

describe('stubs of the edges', () => {
  it('has the elements of an edge', async () => {
    const { element, host } = await render(Page);
    expect(element('[wlKitEdge]').getAttribute('class')).toBe('wl-edge angular-flow__edge');
    expect(host.querySelectorAll('svg[wlFlow] > g')).toHaveLength(8);
  });

  it('registers the template of a type while it exists', async () => {
    const { component, fixture } = await render(Page);
    const registry = fixture.debugElement.injector.get(EdgeTypeRegistry);
    expect(registry.resolve('link')).toBeDefined();
    component.shown.set(false);
    await fixture.whenStable();
    expect(registry.resolve('link')).toBeUndefined();
  });
});
