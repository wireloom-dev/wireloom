import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { SelectionMode, Wireloom, type Node } from '@wireloom/core';
import { Lassoed, LassoedInProvider, around, open, type Point } from './lasso-page.test-d';
import { WlLasso } from './public-api';

type Opened = Awaited<ReturnType<typeof open<Lassoed>>>;

/** A triangle around `a` and `b` that passes below `o`, which the box around it holds. */
const aroundTheEnds: Point[] = [
  { x: -20, y: -20 },
  { x: 200, y: -20 },
  { x: 375, y: 200 },
  { x: 550, y: -20 },
  { x: 800, y: -20 },
  { x: 800, y: 300 },
  { x: -20, y: 300 },
];

const withShift = async (opened: Opened, points: readonly Point[]): Promise<void> => {
  opened.driver.keyDown('Shift');
  await opened.drawn(points);
  opened.driver.keyUp('Shift');
};

describe('the lasso as a replacement of the marquee', () => {
  it('selects what the free shape goes around, with its edges, when the pointer is released', async () => {
    const opened = await open(Lassoed);
    const { driver, flow, selected, line } = opened;
    driver.keyDown('Shift');
    opened.draw(aroundTheEnds);
    await flow.settle();
    expect(line()?.getAttribute('d')).toMatch(/^M-20,-20 L200,-20 .* Z$/);
    expect(selected()).toEqual([]);
    expect(flow.runtime.interaction.active()).toEqual(['marquee']);
    expect(flow.runtime.selection.rect()).toBeNull();
    driver.up();
    driver.keyUp('Shift');
    await flow.settle();
    expect(selected()).toEqual(['a', 'b']);
    expect(flow.runtime.selection.edgeIds()).toEqual(['ab']);
    expect(flow.runtime.selection.boxActive()).toBe(true);
    expect(line()).toBeNull();
    expect(opened.page.heard).toEqual(['start', 'end']);
  });

  it('takes a drag on the pane when the flow selects on drag, and leaves it to the pan otherwise', async () => {
    const opened = await open(Lassoed);
    const before = opened.flow.viewport();
    await opened.drawn(around(-20, -20, 500, 100));
    expect(opened.selected()).toEqual([]);
    expect(opened.page.heard).toEqual([]);

    opened.page.selectionOnDrag.set(true);
    opened.page.panOnDrag.set([1]);
    await opened.flow.settle();
    opened.driver.drag({ x: 10, y: 300 }, { x: 40, y: 320 }, { button: 1 });
    await opened.flow.settle();
    const { x, y } = opened.flow.viewport();
    expect({ x, y }).not.toEqual({ x: before.x, y: before.y });
    await opened.drawn(around(-20 + x, -20 + y, 500 + x, 100 + y));
    expect(opened.selected()).toEqual(['a', 'o']);
  });

  it('asks selectionMode whether a node has to be inside', async () => {
    const opened = await open(Lassoed);
    // Around `a` and the left half of `o`.
    await withShift(opened, around(-20, -20, 360, 100));
    expect(opened.selected()).toEqual(['a']);
    opened.page.selectionMode.set(SelectionMode.Partial);
    await opened.flow.settle();
    await withShift(opened, around(-20, -20, 360, 100));
    expect(opened.selected()).toEqual(['a', 'o']);
  });

  it('leaves out nodes and edges that cannot be selected, and hidden ones', async () => {
    const opened = await open(Lassoed, (page) => {
      page.nodes.update((nodes) =>
        nodes.map((node) => ({ ...node, ...(node.id === 'a' && { selectable: false }), hidden: node.id === 'o' })),
      );
      page.edges.update((edges) => edges.map((edge) => ({ ...edge, selectable: false })));
    });
    await withShift(opened, around(-20, -20, 800, 100));
    expect(opened.selected()).toEqual(['b']);
    expect(opened.flow.runtime.selection.edgeIds()).toEqual([]);
  });

  it('adds to the selection with the multi-selection key, and replaces it without', async () => {
    const opened = await open(Lassoed);
    await withShift(opened, around(-20, -20, 200, 100));
    // The selection key first: a key code is matched with no other key held.
    opened.driver.keyDown('Shift');
    opened.driver.keyDown('Control');
    await opened.drawn(around(580, -20, 800, 100));
    opened.driver.keyUp('Control');
    opened.driver.keyUp('Shift');
    expect(opened.selected()).toEqual(['a', 'b']);
    await withShift(opened, around(280, -20, 500, 100));
    expect(opened.selected()).toEqual(['o']);
    expect(opened.flow.runtime.selection.edgeIds()).toEqual([]);
  });

  it('leaves a press without a move to be a click', async () => {
    const opened = await open(Lassoed);
    await withShift(opened, around(-20, -20, 200, 100));
    opened.driver.keyDown('Shift');
    opened.driver.click({ x: 400, y: 300 });
    opened.driver.keyUp('Shift');
    await opened.flow.settle();
    expect(opened.selected()).toEqual([]);
    expect(opened.line()).toBeNull();
    expect(opened.page.heard).toEqual(['start', 'end']);
  });

  it('gives the marquee its presses back when it is switched off', async () => {
    const opened = await open(Lassoed);
    opened.page.lasso.set(false);
    await opened.flow.settle();
    opened.driver.keyDown('Shift');
    opened.draw([
      { x: -20, y: -20 },
      { x: 500, y: 100 },
    ]);
    expect(opened.flow.runtime.selection.rect()).not.toBeNull();
    expect(opened.line()).toBeNull();
    opened.driver.up();
    expect(opened.selected()).toEqual(['a', 'o']);
  });

  it('works on <wl-flow-provider>', async () => {
    const opened = await open(LassoedInProvider);
    await withShift(opened, aroundTheEnds);
    expect(opened.selected()).toEqual(['a', 'b']);
  });

  it('does nothing while elements cannot be selected', async () => {
    @Component({
      imports: [WlLasso, Wireloom],
      template: `<wire-loom wlLasso [(nodes)]="nodes" [elementsSelectable]="false" />`,
    })
    class Fixed extends Lassoed {}
    const opened = await open(Fixed);
    await withShift(opened, around(-20, -20, 800, 100));
    expect(opened.selected()).toEqual([]);
  });
});

describe('the lasso beside the marquee', () => {
  const complement = () =>
    open(Lassoed, (page) => {
      page.mode.set('complement');
    });

  it('takes a plain drag on the pane, and leaves the one with the selection key to the marquee', async () => {
    const opened = await complement();
    const { driver, flow } = opened;
    const before = flow.viewport();
    opened.draw(aroundTheEnds);
    expect(flow.runtime.interaction.active()).toEqual(['lasso']);
    expect(flow.runtime.selection.rect()).toBeNull();
    driver.up();
    expect(opened.selected()).toEqual(['a', 'b']);
    expect(flow.viewport()).toEqual(before);

    driver.keyDown('Shift');
    opened.draw([
      { x: -20, y: -20 },
      { x: 500, y: 100 },
    ]);
    expect(flow.runtime.interaction.active()).toEqual(['marquee']);
    await flow.settle();
    expect(opened.line()).toBeNull();
    driver.up();
    driver.keyUp('Shift');
    expect(opened.selected()).toEqual(['a', 'o']);
  });

  it('leaves a drag on a node to the node', async () => {
    const opened = await complement();
    await opened.flow.node('a').drag({ x: 40, y: 30 });
    expect(opened.page.nodes()[0]?.position).toEqual({ x: 40, y: 30 });
    expect(opened.page.heard).toEqual([]);
  });
});

describe('a lasso that is given up', () => {
  const shape = around(-20, -20, 800, 100).slice(0, 4);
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
    'the tool being switched off': ({ page }) => {
      page.lasso.set(false);
      TestBed.tick();
    },
  };

  it.each(Object.entries(ways))('by %s leaves no trace', async (name, give) => {
    const opened = await open(Lassoed, (page) => {
      page.mode.set('complement');
      page.zoomOnPinch.set(!name.includes('does not pinch'));
    });
    opened.flow.runtime.selection.select({ nodes: ['o'] });
    opened.flow.runtime.selection.setBoxActive(true);
    await opened.flow.settle();
    opened.steps.length = 0;
    opened.draw(shape);
    give(opened);
    opened.driver.move({ x: 50, y: 200 });
    opened.driver.up();
    opened.driver.up({ pointerId: 2, pointerType: 'touch' });
    await opened.flow.settle();
    expect(opened.selected()).toEqual(['o']);
    expect(opened.line()).toBeNull();
    expect(opened.flow.runtime.selection.boxActive()).toBe(true);
    expect(opened.flow.runtime.interaction.active()).toEqual([]);
    expect(opened.page.heard).toEqual(['start', 'end']);
    expect(opened.steps).toEqual([]);
  });

  it('by a flow that goes leaves no trace', async () => {
    const opened = await open(Lassoed, (page) => {
      page.mode.set('complement');
    });
    opened.draw(shape);
    opened.page.shown.set(false);
    TestBed.tick();
    expect(opened.line()).toBeNull();
    expect(opened.page.heard).toEqual(['start']);
  });
});

describe('a large flow', () => {
  const columns = 100;
  const many = (): Node[] =>
    Array.from({ length: 5000 }, (_, index) => ({
      id: `n${String(index)}`,
      position: { x: (index % columns) * 200, y: Math.floor(index / columns) * 80 },
      data: {},
    }));

  it('looks only at the nodes near the lasso', { timeout: 60_000 }, async () => {
    const opened = await open(Lassoed, (page) => {
      page.nodes.set(many());
      page.edges.set([]);
    });
    const { nodeIndex } = opened.flow.runtime.spatial;
    const search = vi.spyOn(nodeIndex, 'search');
    await withShift(opened, around(-20, -20, 380, 130));
    expect(opened.selected()).toEqual(['n0', 'n1', 'n100', 'n101']);
    const tested = search.mock.results.map(({ value }) => (value as readonly unknown[]).length);
    expect(tested).toHaveLength(1);
    expect(tested[0]).toBeLessThan(20);
  });
});
