import { signal } from '@angular/core';
import { validateSchema } from '@wireloom/kernel';
import { FlowCommands, FlowOptions, ViewportState } from '../contracts';
import { createFlowInjector } from '../testing-internal';
import { panBy, setViewport, zoomIn, zoomOut, zoomTo } from './commands';

function setup() {
  const injector = createFlowInjector();
  injector.get(FlowOptions).connect({ minZoom: signal(0.8), maxZoom: signal(1.3) });
  const state = injector.get(ViewportState);
  state.setSize({ width: 800, height: 600 });
  return { state, commands: injector.get(FlowCommands) };
}

describe('the commands of the viewport', () => {
  it('do what the methods do', async () => {
    const byCommand = setup();
    const byMethod = setup();
    const same = async (command: unknown, method: unknown): Promise<void> => {
      expect(await command).toBe(await method);
      expect(byCommand.state.viewport()).toEqual(byMethod.state.viewport());
    };
    const { commands } = byCommand;
    const { state } = byMethod;
    await same(commands.execute('viewport.zoomIn'), state.zoomBy(1.2));
    await same(commands.execute('viewport.zoomOut', { duration: 0 }), state.zoomBy(1 / 1.2));
    await same(commands.execute('viewport.zoomTo', { zoom: 5 }), state.zoomTo(5));
    await same(commands.execute('viewport.panBy', { x: 5, y: -5 }), state.panBy({ x: 5, y: -5 }).x === 5);
    await same(commands.execute('viewport.panBy', { x: 0, y: 0 }), false);
    const { zoom } = state.viewport();
    await same(commands.execute('viewport.set', { x: 7, y: 8, duration: 0 }), state.setViewport({ x: 7, y: 8, zoom }));
  });

  it('cannot zoom past a limit', async () => {
    const { state, commands } = setup();
    const can = () => [commands.canExecute('viewport.zoomIn')(), commands.canExecute('viewport.zoomOut')()];
    expect(can()).toEqual([true, true]);
    await state.zoomTo(9);
    expect(can()).toEqual([false, true]);
    await state.zoomTo(0.1);
    expect(can()).toEqual([true, false]);
  });

  it.each([zoomIn, zoomOut, zoomTo, panBy, setViewport])('$id is described for an agent', ({ tool }) => {
    expect(tool?.description.length).toBeGreaterThan(80);
    expect(tool?.inputSchema.type).toBe('object');
    expect(tool).toMatchObject({ readOnly: false, consequential: false, untrustedContent: false });
    expect(validateSchema(tool?.inputSchema ?? {})).toEqual([]);
  });
});
