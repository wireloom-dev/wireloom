import { ChangeDetectionStrategy, Component, ViewEncapsulation, inject, signal } from '@angular/core';
import { Flow } from '../flow/flow';
import { FlowModel, type FlowOptions } from '../flow/model';
import { Lasso } from '../gestures/lasso';
import { PanePan } from '../gestures/pane';
import { provideFlowGesture } from '../gestures/provide';
import type { FlowGesture, GestureContext, PointerSample } from '../input/types';
import { FIXTURES, environment, many, type Fixture } from './fixtures';

const query = new URLSearchParams(location.search);

/** Events go to the console, as in the upstream fixtures; `window.flows` serves the measurements. */
export function build(fixture: Fixture, overrides: Partial<FlowOptions> = {}): FlowModel {
  const extra: Partial<FlowOptions> = {
    ...(query.has('direct') ? { directTransform: query.get('direct') === '1' } : {}),
    ...(query.get('scope') === 'element' ? { keyScope: 'element' } : {}),
  };
  const model = new FlowModel({ ...fixture, options: { ...fixture.options, ...extra, ...overrides } });
  model.emit = (name, payload) => console.log(payload === undefined ? name : `${name} ${JSON.stringify(payload)}`);
  ((window as unknown as { flows?: FlowModel[] }).flows ??= []).push(model);
  return model;
}

/** Replaces the built-in pane pan: horizontal only. */
export class HorizontalPan extends PanePan implements FlowGesture {
  override recognize(down: PointerSample, context: GestureContext) {
    const claim = super.recognize(down, context);
    if (!claim) return null;
    return {
      ...claim,
      start: () => {
        const session = claim.start();
        return { ...session, move: (s: PointerSample) => session.move({ ...s, container: { x: s.container.x, y: down.container.y } }) };
      },
    };
  }
}

@Component({
  selector: 'af-third-party',
  imports: [Flow],
  providers: [provideFlowGesture(Lasso), provideFlowGesture(HorizontalPan)],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<af-flow [model]="model" />`,
  styles: ':host { display: block; height: 100% }',
})
export class ThirdParty {
  readonly model = build(environment());
}

@Component({
  selector: 'af-shadow',
  imports: [Flow],
  encapsulation: ViewEncapsulation.ShadowDom,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<af-flow [model]="model" />`,
  styles: ':host { display: block; height: 100% }',
})
export class Shadow {
  readonly model = build(environment());
}

@Component({
  selector: 'af-nested',
  imports: [Flow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<af-flow [model]="outer"><af-flow id="inner" [model]="inner" style="height: 200px" /></af-flow>`,
  styles: `
    :host { display: block; height: 100% }
    :host ::ng-deep .angular-flow__node[data-id='host'] { width: 420px !important; height: 260px !important }
  `,
})
export class Nested {
  readonly outer = build({ nodes: [{ id: 'host', position: { x: 100, y: 100 }, content: 'flow' }] });
  readonly inner = build(environment());
}

@Component({
  selector: 'af-app',
  imports: [Flow, ThirdParty, Shadow, Nested],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly path = location.pathname;
  protected readonly present = signal(true);
  protected readonly models: FlowModel[] = [];
  protected readonly fitView: boolean;

  constructor() {
    const fixture = FIXTURES[this.path];
    if (fixture) this.models.push(build(fixture));
    else if (this.path === '/bench') this.models.push(build(many(Number(query.get('n') ?? 10_000))));
    else if (this.path === '/env/transform' || this.path === '/env/plain') this.models.push(build(environment()));
    else if (this.path === '/env/two-flows') this.models.push(build(environment()), build(environment()));
    this.fitView = !!fixture?.fitView;
    (window as unknown as { removeFlows: () => void }).removeFlows = () => this.present.set(false);
  }
}
