import { Injector, runInInjectionContext, type Provider } from '@angular/core';
import { ManualClock } from '../clock';
import type { FlowGestureClass } from '../types';
import {
  AGENT_TOOL_OPTIONS,
  CHANGE_INTERCEPTORS,
  DRAG_MODIFIERS,
  EDGE_BEHAVIORS,
  EDGE_PATHS,
  FLOW_BEHAVIORS,
  FLOW_CLOCK,
  FLOW_COMMANDS,
  FLOW_DEFAULTS,
  FLOW_GESTURES,
  FLOW_GUARDS,
  FLOW_KEY_BINDINGS,
  FLOW_MESSAGES,
  ID_FACTORY,
  NODE_BEHAVIORS,
  SPATIAL_INDEX_FACTORY,
} from '../tokens';
import { injectExtensions, type ExtensionToken } from '../utils/extensions';
import {
  provideEdgeBehavior,
  provideFlowBehavior,
  provideFlowCommand,
  provideFlowGesture,
  provideNodeBehavior,
  provideWireloom,
  withAgentTools,
  withChangeInterceptors,
  withClock,
  withCommands,
  withDefaults,
  withDragModifiers,
  withEdgePaths,
  withGestures,
  withGuards,
  withIdFactory,
  withKeymap,
  withMessages,
  withSpatialIndex,
} from './index';

const command = { id: 'app.save', execute: () => undefined };
const gesture = class {
  readonly name = 'mine';
} as unknown as FlowGestureClass;
const step = () => undefined;
const factory = () => 'id';
const spatial = () => {
  throw new Error('Not called.');
};

/** What a level registered for an extension point. */
const added = <T>(token: ExtensionToken<T>, providers: Provider[]) =>
  runInInjectionContext(Injector.create({ providers }), () => injectExtensions(token));

describe('provideWireloom', () => {
  it('fills the extension points', () => {
    const guards = { canConnect: () => true };
    const providers = provideWireloom(
      withDefaults({ minZoom: 0.2 }),
      withGestures(gesture, { remove: 'pan' }),
      withCommands(command),
      withKeymap({ 'Mod+s': 'app.save' }),
      withGuards(guards),
      withChangeInterceptors(step),
      withDragModifiers(step as never, step as never),
      withEdgePaths({ wave: step as never }),
      withMessages({ 'controls.zoomIn.ariaLabel': 'Closer' }),
    );
    expect(added(FLOW_DEFAULTS, providers)).toEqual([{ minZoom: 0.2 }]);
    expect(added(FLOW_GESTURES, providers)).toEqual([gesture, { remove: 'pan' }]);
    expect(added(FLOW_COMMANDS, providers)).toEqual([command]);
    expect(added(FLOW_KEY_BINDINGS, providers)).toEqual([{ 'Mod+s': 'app.save' }]);
    expect(added(FLOW_GUARDS, providers)).toEqual([guards]);
    expect(added(CHANGE_INTERCEPTORS, providers)).toEqual([step]);
    expect(added(DRAG_MODIFIERS, providers)).toEqual([step, step]);
    expect(added(EDGE_PATHS, providers)).toEqual([{ wave: step }]);
    expect(added(FLOW_MESSAGES, providers)).toEqual([{ 'controls.zoomIn.ariaLabel': 'Closer' }]);
  });

  it('replaces what a flow has one of', () => {
    const clock = new ManualClock();
    const injector = Injector.create({
      providers: provideWireloom(
        withClock(clock),
        withIdFactory(factory),
        withSpatialIndex(spatial),
        withAgentTools({ prefix: 'a_' }),
      ),
    });
    expect(injector.get(FLOW_CLOCK)).toBe(clock);
    expect(injector.get(ID_FACTORY)).toBe(factory);
    expect(injector.get(SPATIAL_INDEX_FACTORY)).toBe(spatial);
    expect(injector.get(AGENT_TOOL_OPTIONS)).toEqual({ prefix: 'a_' });
    expect(Injector.create({ providers: provideWireloom(withAgentTools()) }).get(AGENT_TOOL_OPTIONS)).toEqual({});
  });

  it('has functions for directives and libraries', () => {
    expect(added(FLOW_GESTURES, provideFlowGesture(gesture))).toEqual([gesture]);
    expect(added(FLOW_COMMANDS, provideFlowCommand(command))).toEqual([command]);
    expect(added(NODE_BEHAVIORS, provideNodeBehavior(step))).toEqual([step]);
    expect(added(EDGE_BEHAVIORS, provideEdgeBehavior(step))).toEqual([step]);
    expect(added(FLOW_BEHAVIORS, provideFlowBehavior(step))).toEqual([step]);
  });

  it('adds to what the levels above have', () => {
    const guards = [{ canConnect: () => true }, { canConnect: () => false }] as const;
    const other = () => undefined;
    const app = Injector.create({
      providers: provideWireloom(
        withGestures(gesture),
        withCommands(command),
        withKeymap({ 'Mod+s': 'app.save' }),
        withGuards(guards[0]),
        withChangeInterceptors(step),
      ),
    });
    const component = Injector.create({
      parent: app,
      providers: provideWireloom(
        withGestures({ remove: 'pan' }),
        withCommands({ ...command, id: 'app.print' }),
        withKeymap({ 'Mod+p': 'app.print' }),
        withGuards(guards[1]),
        withChangeInterceptors(other),
      ),
    });
    const all = <T>(token: ExtensionToken<T>) => runInInjectionContext(component, () => injectExtensions(token));
    expect(all(FLOW_GESTURES)).toEqual([gesture, { remove: 'pan' }]);
    expect(all(FLOW_COMMANDS).map(({ id }) => id)).toEqual(['app.save', 'app.print']);
    expect(all(FLOW_KEY_BINDINGS)).toEqual([{ 'Mod+s': 'app.save' }, { 'Mod+p': 'app.print' }]);
    expect(all(FLOW_GUARDS)).toEqual(guards);
    expect(all(CHANGE_INTERCEPTORS)).toEqual([step, other]);
  });
});
