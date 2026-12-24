// What the stubs of WP-104 promise until it replaces them. WP-104 deletes this file.
import { Component, runInInjectionContext } from '@angular/core';
import { ElementRegistry, InputPipeline } from '../contracts';
import { WlFlow } from '../flow';
import {
  createFlowInjector,
  expectNotImplemented,
  fake,
  paneTarget,
  render,
  renderOnServer,
} from '../testing-internal';
import { FLOW_OVERRIDES } from '../tokens';
import type { InteractionBoundary, WheelSample } from '../types';
import { WlNoDrag, WlNoKey, WlNoPan, WlNoWheel, injectInteraction } from './index';

@Component({
  selector: 'app-boundaries',
  imports: [WlFlow, WlNoDrag, WlNoKey, WlNoPan, WlNoWheel],
  template: `
    <p wlNoDrag>outside a flow</p>
    <div wlFlow>
      <p wlNoDrag wlNoPan></p>
      <p wlNoWheel [wlNoKey]="false"></p>
    </div>
  `,
})
class Boundaries {}

describe('stubs of the input', () => {
  it('listens to nothing', () => {
    const injector = createFlowInjector();
    const pipeline = injector.get(InputPipeline);
    const registry = injector.get(ElementRegistry);
    pipeline.attach(document.body)();
    pipeline.addGesture({ name: 'app-lasso', priority: 45 })();
    pipeline.onTarget('node', 'click', () => undefined)();
    pipeline.onKey(() => undefined)();
    pipeline.onFocus(() => undefined)();
    registry.register(document.body, { kind: 'pane' })();
    expect(registry.elementOf('node', 'a')).toBeNull();
    expectNotImplemented('WP-104', [
      () => pipeline.hitTest({ x: 0, y: 0 }),
      () => {
        pipeline.dispatch({ target: paneTarget } as WheelSample);
      },
      () => registry.resolve([], document.body),
    ]);
  });

  it('sees nobody do anything', () => {
    const { active, connecting, dragging, panning, pointerDown, selecting } = runInInjectionContext(
      createFlowInjector(),
      injectInteraction,
    );
    expect(active()).toEqual([]);
    expect([connecting(), dragging(), panning(), pointerDown(), selecting()]).toEqual(Array(5).fill(false));
  });

  it('registers boundaries inside a flow and ends them with their element', async () => {
    const known = new Map<string, () => boolean>();
    const registry = fake(ElementRegistry, {
      registerBoundary: (_element: Element, boundary: InteractionBoundary, enabled: () => boolean) => {
        known.set(boundary, enabled);
        return () => known.delete(boundary);
      },
    });
    const { fixture } = await render(Boundaries, [
      { provide: FLOW_OVERRIDES, useValue: [{ provide: ElementRegistry, useValue: registry }] },
    ]);
    expect([...known].map(([boundary, enabled]) => [boundary, enabled()])).toEqual([
      ['nodrag', true],
      ['nopan', true],
      ['nokey', false],
      ['nowheel', true],
    ]);
    fixture.destroy();
    expect(known.size).toBe(0);
  });

  it('renders on the server', async () => {
    expect(await renderOnServer(Boundaries)).toContain('outside a flow');
  });
});
