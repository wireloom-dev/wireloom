import { validateSchema } from '@wireloom/kernel';
import { FitViewController, FlowCommands, NodesState } from '../contracts';
import { FakeNodesState, createFlowInjector, provideFake, testNode } from '../testing-internal';
import { fitView } from './commands';

describe('the command viewport.fitView', () => {
  it('runs the method, and not while there are no nodes (US-160-04)', async () => {
    const asked: unknown[] = [];
    const injector = createFlowInjector(
      { provide: NodesState, useClass: FakeNodesState },
      provideFake(FitViewController, {
        fitView: (options) => {
          asked.push(options);
          return Promise.resolve(true);
        },
      }),
    );
    const commands = injector.get(FlowCommands);
    const can = commands.canExecute('viewport.fitView');
    expect(can()).toBe(false);
    expect(await commands.execute('viewport.fitView')).toBeUndefined();
    injector.get(NodesState).setNodes([testNode('a', 0, 0)]);
    expect(can()).toBe(true);
    expect(await commands.execute('viewport.fitView')).toBe(true);
    await commands.execute('viewport.fitView', { nodeIds: ['a', 'b'], padding: 5, duration: 100 });
    expect(asked).toEqual([{}, { nodes: [{ id: 'a' }, { id: 'b' }], padding: 5, duration: 100 }]);
  });

  it('is described for an agent', () => {
    const { tool } = fitView;
    expect(tool?.description.length).toBeGreaterThan(80);
    expect(tool).toMatchObject({ readOnly: false, consequential: false, untrustedContent: false });
    expect(validateSchema(tool?.inputSchema ?? {})).toEqual([]);
  });
});
