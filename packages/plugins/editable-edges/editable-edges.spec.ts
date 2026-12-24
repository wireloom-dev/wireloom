import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  Wireloom,
  provideEdgeLayer,
  provideWireloom,
  withEdgePaths,
  type EdgePathFn,
  type XYPosition,
} from '@wireloom/core';
import { injectFlowTools, withAgentTools } from '@wireloom/primitives/agent-tools';
import {
  Controlled,
  Editor,
  EditorInProvider,
  InTemplate,
  Page,
  Uncontrolled,
  open,
} from './editable-edges-page.test-d';
import { WlEditableEdges, linearPath } from './public-api';

const first = { x: 200, y: 100 };
const second = { x: 400, y: 200 };

/** Where a control is, from its style. */
const placeOf = (control: HTMLElement): XYPosition => {
  const [x = Number.NaN, y = Number.NaN] = [...control.style.transform.matchAll(/(-?[\d.]+)px/g)].map(([, n]) =>
    Number(n),
  );
  return { x, y };
};

describe('an edge with control points', () => {
  it('is drawn through them, is hit there, and shows its controls while it is the only one selected', async () => {
    const { flow, controls, path, page, root } = await open(Editor);
    expect(path()).toContain('L200,100 L400,200 L');
    expect(flow.runtime.spatial.edgesAt({ x: 300, y: 150 }, 1)).toEqual(['ab']);
    expect(controls()).toEqual([
      'Add control point 1',
      'Control point 1 of 2',
      'Add control point 2',
      'Control point 2 of 2',
      'Add control point 3',
    ]);
    expect(root.querySelector('[role="group"].wl-edge-points')?.getAttribute('aria-label')).toBe(
      'Control points: Edge from a to b',
    );

    page.edges.update((edges) => edges.map((edge) => ({ ...edge, selected: true })));
    await flow.settle();
    expect(controls()).toEqual([]);
    flow.runtime.selection.replace({ edges: ['cb'] });
    await flow.settle();
    expect(controls()).toEqual([]);
    flow.runtime.selection.replace({ edges: ['ac'] });
    await flow.settle();
    expect(controls()).toEqual(['Add control point 1']);
  });

  it('has controls of the same size at every zoom', async () => {
    const { flow, control } = await open(Editor);
    for (const zoom of [0.5, 2]) {
      await flow.runtime.viewport.setViewport({ x: 30, y: 0, zoom });
      await flow.settle();
      const { transform, width } = control('Control point 1').style;
      expect(transform).toContain(`translate(200px, 100px) scale(${String(1 / zoom)})`);
      expect(width).toBe('24px');
    }
  });

  it('works on <wl-flow-provider>', async () => {
    const { drag, points, steps } = await open(EditorInProvider);
    await drag('Control point 1', first, { x: 210, y: 130 });
    expect(points()).toEqual([{ x: 210, y: 130 }, second]);
    expect(steps).toHaveLength(1);
  });

  it('can have a type of the application, with a path function of its own', async () => {
    const wave: EdgePathFn = (params) => linearPath(params);
    const { controls, page, flow, root } = await open(
      Editor,
      (editor) => {
        editor.types.set(['wave']);
        editor.edges.update((edges) => edges.map((edge) => ({ ...edge, type: edge.id === 'ab' ? 'wave' : 'default' })));
      },
      [provideWireloom(withEdgePaths({ wave }))],
    );
    expect(root.querySelector('.angular-flow__edge-wave')).not.toBeNull();
    expect(controls()).toHaveLength(5);
    // A path without a piece for each point: there is a place for a new one between any two all the same.
    page.types.set(['default']);
    page.edges.update((edges) => edges.map((edge) => ({ ...edge, type: 'default' })));
    await flow.settle();
    expect(controls()).toHaveLength(5);
  });

  it('is left to an edge layer to draw, because it is only a path', async () => {
    const { EdgeLayer } = await import('@wireloom/core');
    const asked: string[] = [];
    class Layer extends EdgeLayer {
      draws({ id }: { id: string }): boolean {
        asked.push(id);
        return false;
      }
      create(): null {
        return null;
      }
    }
    await open(Editor, undefined, [provideEdgeLayer(() => new Layer())]);
    expect(asked).toContain('ab');
  });
});

describe('a pointer', () => {
  it('moves a point in one step, held where it was grabbed, and one undo takes it back', async () => {
    const { drag, points, steps, undo, flow } = await open(Editor);
    await drag('Control point 2', { x: 405, y: 196 }, { x: 455, y: 246 });
    expect(points()).toEqual([first, { x: 450, y: 250 }]);
    expect(steps).toHaveLength(1);
    expect(steps[0]?.meta).toMatchObject({ origin: 'user', gesture: 'edge-point', label: 'move edge point' });
    expect(flow.runtime.spatial.edgesAt({ x: 450, y: 250 }, 1)).toEqual(['ab']);
    await undo();
    expect(points()).toEqual([first, second]);
  });

  it('adds a point with a drag from between two, in one step', async () => {
    const { drag, points, steps, control, undo } = await open(Editor);
    const from = placeOf(control('Add control point 2'));
    expect(from).toEqual({ x: 300, y: 150 });
    await drag('Add control point 2', from, { x: 300, y: 250 });
    expect(points()).toEqual([first, { x: 300, y: 250 }, second]);
    expect(steps).toHaveLength(1);
    await undo();
    expect(points()).toEqual([first, second]);
  });

  it('adds a point where the line is with a click between two', async () => {
    const { driver, flow, control, points, steps, undo } = await open(Editor);
    driver.click({ x: 300, y: 150 }, { on: control('Add control point 2') });
    await flow.settle();
    expect(points()).toEqual([first, { x: 300, y: 150 }, second]);
    expect(steps).toHaveLength(1);
    await undo();
    expect(points()).toEqual([first, second]);
  });

  it('adds a point to the line with a double click, and removes one with a double click on it', async () => {
    const { driver, flow, control, points, steps, undo } = await open(Editor);
    // Beside the line: the point goes onto it.
    driver.doubleClick({ x: 299, y: 152 }, { on: flow.edge('ab').element });
    await flow.settle();
    expect(points()).toHaveLength(3);
    const { x = 0, y = 0 } = points()[1] ?? {};
    expect(y).toBeCloseTo(x / 2, 1);
    expect(Math.hypot(x - 299, y - 152)).toBeLessThan(3);
    driver.doubleClick(first, { on: control('Control point 1') });
    await flow.settle();
    expect(points()).toHaveLength(2);
    expect(points()[1]).toEqual(second);
    expect(steps).toHaveLength(2);
    await undo();
    expect(points()).toHaveLength(3);
    await undo();
    expect(points()).toEqual([first, second]);
  });

  it('adds one point and removes none with a double click between two', async () => {
    const { flow, driver, control, points, steps } = await open(Editor);
    driver.click({ x: 300, y: 150 }, { on: control('Add control point 2') });
    await flow.settle();
    // The new point is on top now, so the second click is on it.
    driver.click({ x: 300, y: 150 }, { on: control('Control point 2') });
    await flow.settle();
    expect(points()).toHaveLength(3);
    expect(steps).toHaveLength(1);
  });

  it('snaps to the grid of the flow', async () => {
    const { drag, points, flow, driver, control } = await open(Editor, (page) => {
      page.snap.set(true);
    });
    await drag('Control point 1', first, { x: 233, y: 118 });
    expect(points()[0]).toEqual({ x: 240, y: 120 });
    driver.click({ x: 0, y: 0 }, { on: control('Add control point 2') });
    await flow.settle();
    const { x = 1, y = 1 } = points()[1] ?? {};
    expect([x % 20, y % 20]).toEqual([0, 0]);
  });

  it('makes no step of a drag that ends where it began, or of a click', async () => {
    const { driver, control, steps, points, flow } = await open(Editor);
    driver.down(first, { on: control('Control point 1') });
    driver.move({ x: 240, y: 120 });
    driver.move(first);
    driver.up();
    driver.click(first, { on: control('Control point 1') });
    await flow.settle();
    expect(steps).toEqual([]);
    expect(points()).toEqual([first, second]);
  });

  it('with the selection key or another button does what it does elsewhere', async () => {
    const { driver, drag, points, control, flow } = await open(Editor);
    driver.drag(first, { x: 300, y: 300 }, { on: control('Control point 1'), button: 2 });
    await flow.settle();
    expect(points()).toEqual([first, second]);
    driver.keyDown('Shift');
    await drag('Control point 1', first, { x: 210, y: 130 });
    driver.keyUp('Shift');
    expect(points()[0]).toEqual({ x: 210, y: 130 });
  });
});

describe('a drag that is given up', () => {
  type Opened = Awaited<ReturnType<typeof open<Editor>>>;
  const ways: Record<string, (opened: Opened) => void> = {
    Escape: ({ driver }) => {
      driver.press('Escape');
    },
    'a pointer the browser cancels': ({ driver }) => {
      driver.cancel();
    },
    'a second finger that pinches': ({ driver }) => {
      driver.down({ x: 100, y: 300 }, { pointerId: 2, pointerType: 'touch' });
    },
    'a second finger where the flow does not pinch': ({ driver }) => {
      driver.down({ x: 100, y: 300 }, { pointerId: 2, pointerType: 'touch' });
    },
    'the plugin being switched off': ({ page, driver }) => {
      page.on.set(false);
      TestBed.tick();
      driver.up();
    },
  };
  const names = ['Control point 1', 'Add control point 2'];

  it.each(Object.entries(ways).flatMap(([name, give]) => names.map((control) => [name, control, give] as const)))(
    'by %s leaves no trace: %s',
    async (name, control, give) => {
      const opened = await open(Editor, (page) => {
        page.zoomOnPinch.set(!name.includes('does not pinch'));
      });
      const { driver, flow, points, steps } = opened;
      driver.down(first, { on: opened.control(control) });
      driver.move({ x: 240, y: 180 });
      await flow.settle();
      driver.move({ x: 250, y: 190 });
      await flow.settle();
      expect(opened.drawn()).not.toEqual([first, second]);
      give(opened);
      await flow.settle();
      expect(opened.drawn()).toEqual([first, second]);
      driver.move({ x: 50, y: 200 });
      driver.up();
      driver.up({ pointerId: 2, pointerType: 'touch' });
      await flow.settle();
      expect(points()).toEqual([first, second]);
      expect(steps).toEqual([]);
      expect(flow.runtime.interaction.active()).toEqual([]);
    },
  );

  it('can be followed by another one', async () => {
    const { driver, control, drag, points } = await open(Editor);
    driver.down(first, { on: control('Control point 1') });
    driver.move({ x: 240, y: 180 });
    driver.press('Escape');
    driver.up();
    await drag('Control point 1', first, { x: 210, y: 130 });
    expect(points()[0]).toEqual({ x: 210, y: 130 });
  });

  it('ends with the edge, and with the flow', async () => {
    const { driver, control, page, flow } = await open(Editor);
    driver.down(first, { on: control('Control point 1') });
    driver.move({ x: 240, y: 180 });
    page.edges.update((edges) => edges.filter(({ id }) => id !== 'ab'));
    driver.move({ x: 250, y: 190 });
    await flow.settle();
    driver.up();
    await flow.settle();
    expect(page.edges()).toHaveLength(2);

    flow.runtime.selection.replace({ edges: ['ac'] });
    await flow.settle();
    driver.down({ x: 75, y: 150 }, { on: control('Add control point 1') });
    driver.move({ x: 20, y: 150 });
    page.shown.set(false);
    expect(() => {
      TestBed.tick();
    }).not.toThrow();
    expect(page.edges().find(({ id }) => id === 'ac')?.pathOptions).toBeUndefined();
  });
});

describe('the keyboard', () => {
  it('goes from the edge to its points and back, and adds, moves and removes them', async () => {
    const { flow, root, controls, points, steps, attach, page } = await open(Editor);
    const detach = attach();
    const active = () =>
      document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.getAttribute('data-id');
    const { ac } = { ac: root.querySelector<SVGElement>('[data-id="ac"]') };
    ac?.focus();
    await flow.press('F2');
    expect(controls()).toEqual(['Add control point 1']);
    expect(active()).toBe('Add control point 1');

    // What the browser makes of Enter and Space on a button.
    (document.activeElement as HTMLElement).click();
    await flow.settle();
    expect(active()).toBe('Control point 1 of 1');
    const [added] = points('ac');
    if (!added) throw new Error('No point.');

    await flow.press('ArrowRight');
    await flow.press('Shift+ArrowUp');
    expect(points('ac')).toEqual([{ x: added.x + 5, y: added.y - 20 }]);
    expect(flow.runtime.announcer.message()).toContain(`Moved control point 1 to x: ${String(added.x + 5)}`);
    expect(steps.map(({ meta }) => meta.label)).toEqual(['add edge point', 'move', 'move']);
    // The edge is selected, and is not what the key deletes. A key that is held removes one point.
    flow.driver.keyDown('Delete');
    flow.driver.keyDown('Delete');
    flow.driver.keyUp('Delete');
    await flow.settle();
    expect(points('ac')).toEqual([]);
    expect(active()).toBe('Add control point 1');
    await flow.press('Backspace');
    expect(page.edges()).toHaveLength(3);

    await flow.press('Escape');
    expect(active()).toBe('Edge from a to c');
    detach();
  });

  it('goes to the next point after one is removed, and stays on the last', async () => {
    const { flow, control, points, attach } = await open(Editor);
    const detach = attach();
    const active = () => document.activeElement?.getAttribute('aria-label');
    control('Control point 1').focus();
    await flow.press('Delete');
    expect(points()).toEqual([second]);
    expect(active()).toBe('Control point 1 of 1');
    detach();
  });

  it('goes to the first point of an edge that is selected already', async () => {
    const { flow, root, attach, steps } = await open(Editor);
    const detach = attach();
    root.querySelector<SVGElement>('[data-id="ab"]')?.focus();
    await flow.press('F2');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Control point 1 of 2');
    expect(steps).toEqual([]);
    root.querySelector<SVGElement>('[data-id="cb"]')?.focus();
    await flow.press('F2');
    expect(flow.runtime.selection.edgeIds()).toEqual(['ab']);
    detach();
  });

  it('moves by the grid of the flow', async () => {
    const { flow, control, points, attach } = await open(Editor, (page) => {
      page.snap.set(true);
    });
    const detach = attach();
    control('Control point 1').focus();
    await flow.press('ArrowDown');
    expect(points()[0]).toEqual({ x: 200, y: 120 });
    detach();
  });

  it('does not reach the controls when the flow has no keyboard', async () => {
    const { control } = await open(Editor, (page) => {
      page.noKeyboard.set(true);
    });
    expect(control('Control point 1').tabIndex).toBe(-1);
  });

  it('is told the names of an application', async () => {
    const { controls, root, control } = await open(Editor, (page) => {
      page.labels.set({ point: (number) => `Punkt ${String(number)}`, help: 'Pfeiltasten' });
      page.edges.update((edges) => edges.map((edge) => ({ ...edge, ariaLabel: 'Weg' })));
    });
    expect(controls().slice(0, 2)).toEqual(['Add control point 1', 'Punkt 1']);
    expect(root.querySelector('.wl-edge-points')?.getAttribute('aria-label')).toBe('Control points: Weg');
    const help = control('Punkt 1').getAttribute('aria-describedby') ?? '';
    expect(root.querySelector(`[id="${help}"]`)?.textContent).toBe('Pfeiltasten');
  });
});

describe('an edge that may not be edited', () => {
  const ways: Record<string, (page: Editor) => void> = {
    'the plugin is switched off': (page) => {
      page.on.set(false);
    },
    'canEditEdge says no': (page) => {
      page.canEdit.set(({ id }) => id !== 'ab');
    },
    'it cannot be selected': (page) => {
      page.edges.update((edges) => edges.map((edge) => ({ ...edge, selectable: false })));
    },
    'nothing can be selected': (page) => {
      page.selectable.set(false);
    },
    'it is hidden': (page) => {
      page.edges.update((edges) => edges.map((edge) => ({ ...edge, hidden: true })));
    },
    'it has another type': (page) => {
      page.edges.update((edges) => edges.map((edge) => ({ ...edge, type: 'straight' })));
    },
  };

  it.each(Object.entries(ways))('because %s has no controls, and no command changes it', async (_, prepare) => {
    const { controls, run, points, steps, driver, flow, root } = await open(Editor, prepare);
    expect(controls()).toEqual([]);
    expect(await run('edgePoint.add', { edge: 'ab' })).toBeNull();
    expect(await run('edgePoint.move', { edge: 'ab', index: 0, position: { x: 0, y: 0 } })).toBe(false);
    expect(await run('edgePoint.remove', { edge: 'ab', index: 0 })).toBe(false);
    expect(await run('edgePoint.focus', { edge: 'ab' })).toBe(false);
    const line = root.querySelector('[data-id="ab"]');
    if (line) driver.doubleClick({ x: 300, y: 150 }, { on: line });
    await flow.settle();
    expect(points()).toEqual([first, second]);
    expect(steps).toEqual([]);
  });
});

it('an edge that a template declares takes its points from there, and is left alone', async () => {
  const { flow, controls, run, steps } = await open(InTemplate);
  expect(flow.runtime.edges.selectedIds()).toEqual(['ab']);
  expect(controls()).toEqual([]);
  expect(await run('edgePoint.add', { edge: 'ab' })).toBeNull();
  expect(steps).toEqual([]);
});

it('an edge of a flow that keeps the diagram itself can be edited', async () => {
  const { drag, drawn } = await open(Uncontrolled);
  await drag('Control point 1', first, { x: 210, y: 130 });
  expect(drawn()).toEqual([{ x: 210, y: 130 }, second]);
});

describe('the commands', () => {
  it('add a point where they are told, or where there is most room', async () => {
    const { run, points, steps } = await open(Editor);
    expect(await run('edgePoint.add', { edge: 'ab', position: { x: 300, y: 160 } })).toBe(1);
    expect(points()).toEqual([first, { x: 300, y: 160 }, second]);
    expect(await run('edgePoint.add', { edge: 'ab', index: 0, position: { x: 9, y: 9 } })).toBe(0);
    expect(points()[0]).toEqual({ x: 9, y: 9 });
    // From the last point to the node `b` it is farthest.
    expect(await run('edgePoint.add', { edge: 'ab' })).toBe(4);
    expect(points()).toHaveLength(5);
    expect(await run('edgePoint.add', { edge: 'ab', index: 9 })).toBeNull();
    expect(await run('edgePoint.add', { edge: 'nobody' })).toBeNull();
    expect(steps).toHaveLength(3);
  });

  it('move and remove a point, and keep the other options of the path', async () => {
    const { run, points, edge, flow } = await open(Editor, (page) => {
      page.edges.update((edges) =>
        edges.map((each) => ({ ...each, pathOptions: { ...each.pathOptions, curvature: 0.7 } })),
      );
    });
    expect(await run('edgePoint.move', { edge: 'ab', index: 1, position: { x: 1, y: 2 } })).toBe(true);
    expect(await run('edgePoint.move', { edge: 'ab', index: 7, position: { x: 1, y: 2 } })).toBe(false);
    expect(points()).toEqual([first, { x: 1, y: 2 }]);
    expect(await run('edgePoint.remove', { edge: 'ab', index: 0 })).toBe(true);
    expect(await run('edgePoint.remove', { edge: 'ab', index: 7 })).toBe(false);
    expect(edge('ab')?.pathOptions).toEqual({ points: [{ x: 1, y: 2 }], curvature: 0.7 });
    // What nobody at a control asked for takes no focus.
    expect(flow.element.contains(document.activeElement)).toBe(false);
  });
});

describe('an agent', () => {
  let tools: ReturnType<typeof injectFlowTools> | undefined;
  @Component({ selector: 'app-agent', template: '', encapsulation: ViewEncapsulation.None })
  class Agent {
    constructor() {
      tools = injectFlowTools();
    }
  }
  @Component({
    imports: [Agent, WlEditableEdges, Wireloom],
    template: `<wire-loom wlEditableEdges [(nodes)]="nodes" [(edges)]="edges"><app-agent /></wire-loom>`,
    encapsulation: ViewEncapsulation.None,
  })
  class WithAgent extends Page {}

  it('has the commands as tools, and what it sends is checked', async () => {
    const { flow, points, steps } = await open(WithAgent, undefined, [provideWireloom(withAgentTools())]);
    const call = async (name: string, input: unknown) => {
      const result = await tools?.call(name, input);
      await flow.settle();
      return result;
    };
    const position = { x: 300, y: 160 };
    expect(await call('edgePoint_add', { edge: 'ab', position })).toEqual({ ok: true, result: 1 });
    expect(await call('edgePoint_move', { edge: 'ab', index: 1, position: { x: 1, y: 2 } })).toMatchObject({
      ok: true,
    });
    expect(await call('edgePoint_remove', { edge: 'ab', index: 0 })).toEqual({ ok: true, result: true });
    expect(points()).toEqual([{ x: 1, y: 2 }, second]);
    expect(steps.map(({ meta }) => meta.origin)).toEqual(['agent', 'agent', 'agent']);
    expect(await call('edgePoint_move', { edge: 'ab', index: 0, position: { x: 'far', y: 2 } })).toMatchObject({
      ok: false,
    });
    expect(await call('edgePoint_focus', { edge: 'ab' })).toMatchObject({ ok: false });
  });
});

describe('a controlled flow', () => {
  it('tells every change, and shows what the application makes of it', async () => {
    const { drag, driver, control, points, flow, run, page } = await open(Controlled);
    await drag('Control point 1', first, { x: 210, y: 130 });
    expect(points()).toEqual([{ x: 210, y: 130 }, second]);
    expect(await run('edgePoint.add', { edge: 'ab', index: 2, position: { x: 500, y: 250 } })).toBe(2);
    expect(points()).toHaveLength(3);
    await flow.node('a').drag({ x: 40, y: 20 });
    expect(points()).toEqual([{ x: 250, y: 150 }, second, { x: 500, y: 250 }]);

    // The drag has selected the node instead.
    flow.runtime.selection.replace({ edges: ['ab'] });
    await flow.settle();
    driver.down({ x: 250, y: 150 }, { on: control('Control point 1') });
    driver.move({ x: 0, y: 0 });
    await flow.settle();
    driver.cancel();
    await flow.settle();
    expect(points()[0]).toEqual({ x: 250, y: 150 });

    page.accepts = false;
    await drag('Control point 1', { x: 250, y: 150 }, { x: 0, y: 0 });
    expect(points()[0]).toEqual({ x: 250, y: 150 });
  });
});
