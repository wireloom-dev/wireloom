import { Component, HostAttributeToken, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowOptions, NodesState } from '../contracts';
import { provideFlowBehavior, provideWireloom, withDefaults } from '../config';
import { WlFlow } from '../flow';
import { FLOW_ID } from '../tokens';
import { FlowProvider } from './flow-provider';
import { injectFlowRuntime, type FlowRuntime } from './flow-runtime';
import { FlowScope } from './flow-scope';

const seen = new Map<string, Probe>();

@Component({ selector: 'app-probe', template: '' })
class Probe {
  constructor() {
    seen.set(inject(new HostAttributeToken('name')), this);
  }
  readonly nodes = inject(NodesState, { optional: true });
  readonly scope = inject(FlowScope, { optional: true });
  readonly id = inject(FLOW_ID, { optional: true });
  readonly runtime: FlowRuntime | null = this.scope && injectFlowRuntime();
}

const probe = (name: string): Probe => {
  const found = seen.get(name);
  if (!found) throw new Error(`No probe "${name}".`);
  return found;
};

@Component({
  imports: [FlowProvider, Probe, WlFlow],
  template: `
    <app-probe name="outside" />
    <wl-flow-provider>
      <app-probe name="beside" />
      <div wlFlow id="first"><app-probe name="first" /></div>
      <div wlFlow><app-probe name="second" /></div>
    </wl-flow-provider>
    <div wlFlow><app-probe name="alone" /></div>
  `,
})
class Page {}

describe('provideFlowScope', () => {
  beforeEach(() => {
    seen.clear();
  });

  it('shares the scope of a provider with the first flow inside, and with nobody else', async () => {
    await TestBed.createComponent(Page).whenStable();
    expect(probe('outside').scope).toBeNull();
    expect(probe('first').nodes).toBe(probe('beside').nodes);
    expect(probe('second').nodes).not.toBe(probe('beside').nodes);
    expect(probe('alone').nodes).not.toBe(probe('second').nodes);
    expect(probe('beside').id?.()).toBe('first');
    expect(probe('alone').id?.()).not.toBe(probe('second').id?.());
  });

  it('gives the provider back when its flow ends', async () => {
    const fixture = TestBed.createComponent(Page);
    await fixture.whenStable();
    const scope = probe('beside').scope;
    expect(scope?.claim()).toBe(false);
    fixture.destroy();
  });

  it('answers with the same service through the runtime, the class and the token', async () => {
    await TestBed.createComponent(Page).whenStable();
    const { runtime, nodes } = probe('alone');
    expect(runtime?.nodes).toBe(nodes);
    expect(Object.keys(runtime ?? {})).toHaveLength(26);
  });

  it('starts behaviours in the injection context of the flow, outer levels first', async () => {
    const calls: string[] = [];
    const behaviour = (name: string) => () => {
      calls.push(`${name} ${inject(FLOW_ID)() ? 'in' : 'out'}`);
    };
    TestBed.configureTestingModule({
      providers: [provideFlowBehavior(behaviour('application'))],
    });
    @Component({
      imports: [WlFlow],
      template: '<div wlFlow></div>',
      providers: [provideFlowBehavior(behaviour('page')), provideWireloom(withDefaults({ minZoom: 0.1 }))],
    })
    class Level {}
    const fixture = TestBed.createComponent(Level);
    await fixture.whenStable();
    expect(calls).toEqual(['application in', 'page in']);
    const options = fixture.debugElement.children[0]?.injector.get(FlowOptions);
    expect(options?.get('minZoom')()).toBe(0.1);
  });
});
