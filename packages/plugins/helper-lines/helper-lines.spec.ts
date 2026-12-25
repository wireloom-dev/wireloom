import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { OnFlow, OnProvider, Without, node, open } from './helper-lines-page.test-d';
import { WlHelperLines } from './public-api';

describe('a drag', () => {
  it.each([OnFlow, OnProvider])('snaps to a node near by and shows what is in line', async (page) => {
    const { hold, drop, at, guides, steps } = await open(page);
    // Its left side is 3 from the one of `b`, and the right sides are as far, because both are as wide.
    await hold({ x: 208, y: 100 });
    expect(at('a')).toEqual({ x: 211, y: 100 });
    expect(guides()).toEqual(['211,100L211,247', '361,100L361,247']);
    await drop();
    expect(at('a')).toEqual({ x: 211, y: 100 });
    expect(guides()).toEqual([]);
    expect(steps).toHaveLength(1);
  });

  it('snaps on both axes at once, and leaves the line beyond the tolerance', async () => {
    const { hold, move, at, guides } = await open(OnFlow);
    await hold({ x: 209, y: 210 - 41 });
    expect(at('a')).toEqual({ x: 211, y: 167 });
    expect(guides()).toHaveLength(3);
    await move({ x: 217, y: 160 });
    expect(at('a')).toEqual({ x: 217, y: 160 });
    expect(guides()).toEqual([]);
  });

  it('shows a guide for a node that is in line and has not moved yet', async () => {
    const { hold, at, guides } = await open(OnFlow, ({ nodes }) => {
      nodes.set([node('a', 211, 0), node('b', 211, 207)]);
    });
    await hold({ x: 3, y: 0 });
    expect(at('a')).toEqual({ x: 211, y: 0 });
    expect(guides()).toHaveLength(2);
  });

  it('makes the gaps beside it equal, and shows them', async () => {
    const { hold, at, guides } = await open(OnFlow, ({ nodes }) => {
      nodes.set([node('a', 700, 303), node('b', 0, 0, { height: 90 }), node('c', 190, 0, { height: 90 })]);
    });
    await hold({ x: -318, y: -290 });
    expect(at('a')).toEqual({ x: 380, y: 13 });
    // Each gap is a line with a bar at both ends.
    expect(guides()).toEqual([
      '150,45L190,45',
      '150,41L150,49',
      '190,41L190,49',
      '340,33L380,33',
      '340,29L340,37',
      '380,29L380,37',
    ]);
  });

  it('has a tolerance in pixels of the screen, which is an input', async () => {
    const { flow, page, hold, drop, move, at } = await open(OnFlow);
    await flow.zoom(2, { x: 0, y: 0 });
    // 3 in the flow are 6 on the screen.
    await hold({ x: 208, y: 100 });
    expect(at('a').x).toBe(208);
    page.tolerance.set(8);
    await flow.settle();
    await move({ x: 207.5, y: 100 });
    expect(at('a').x).toBe(211);
    await drop();
  });

  it('looks no farther than the reach', async () => {
    const { page, flow, hold, move, at } = await open(OnFlow);
    page.reach.set(60);
    await flow.settle();
    // 107 above the other one.
    await hold({ x: 208, y: 60 });
    expect(at('a').x).toBe(208);
    await move({ x: 208, y: 120 });
    expect(at('a').x).toBe(211);
  });

  it('is off while the key is held, and while the input says so', async () => {
    const { flow, page, hold, move, at, guides } = await open(OnFlow);
    await hold({ x: 208, y: 100 });
    expect(guides()).toHaveLength(2);
    flow.driver.keyDown('Alt');
    await flow.settle();
    expect(guides()).toEqual([]);
    await move({ x: 209, y: 100 });
    expect(at('a').x).toBe(209);
    flow.driver.keyUp('Alt');
    await move({ x: 208, y: 100 });
    expect(at('a').x).toBe(211);
    page.on.set(false);
    await move({ x: 208, y: 100 });
    expect(guides()).toEqual([]);
    await move({ x: 209, y: 100 });
    expect(at('a').x).toBe(209);
  });

  it('takes another key, or none', async () => {
    const { flow, page, hold, move, at } = await open(OnFlow);
    page.offKey.set('q');
    await flow.settle();
    flow.driver.keyDown('q');
    await hold({ x: 208, y: 100 });
    expect(at('a').x).toBe(208);
    page.offKey.set(null);
    await flow.settle();
    await move({ x: 209, y: 100 });
    expect(at('a').x).toBe(211);
  });

  it('knows a key that was held before anything was dragged', async () => {
    const { flow, hold, at } = await open(OnFlow);
    flow.driver.keyDown('Alt');
    await hold({ x: 208, y: 100 });
    expect(at('a').x).toBe(208);
  });

  it('moves several nodes as one box', async () => {
    const { hold, at, guides, flow } = await open(OnFlow, ({ nodes }) => {
      nodes.set([
        node('a', 0, 0, { selected: true }),
        node('c', 60, 70, { selected: true }),
        node('b', 500, 300, { width: 77 }),
      ]);
    });
    // The right side of the box is the one of `c`, at 210.
    await hold({ x: 292, y: 100 });
    expect(at('a')).toEqual({ x: 290, y: 100 });
    expect(at('c')).toEqual({ x: 350, y: 170 });
    expect(guides()).toEqual(['500,100L500,340']);
    expect(flow.runtime.nodes.selectedIds()).toEqual(['a', 'c']);
  });

  it('does not count the children of a dragged node, and counts the parent of a dragged child', async () => {
    const family = [
      node('a', 0, 0, { width: 300, height: 200 }),
      node('child', 60, 70, { parentId: 'a' }),
      node('b', 900, 900),
    ];
    const { hold, drop, at, guides } = await open(OnFlow, ({ nodes }) => {
      nodes.set(family);
    });
    await hold({ x: 33, y: 44 });
    expect(at('a')).toEqual({ x: 33, y: 44 });
    expect(guides()).toEqual([]);
    await drop();
    // The centre of the parent is at 150, 100.
    await hold({ x: 13, y: 30 }, 'child');
    expect(at('child')).toEqual({ x: 75, y: 100 });
    expect(guides()).toHaveLength(2);
  });

  it('keeps away from a parent that grows with the node', async () => {
    const { hold, at, guides } = await open(OnFlow, ({ nodes }) => {
      nodes.set([
        node('b', 0, 0, { width: 300, height: 200 }),
        node('a', 60, 70, { parentId: 'b', expandParent: true }),
      ]);
    });
    await hold({ x: 93, y: 23 });
    expect(at('a')).toEqual({ x: 153, y: 93 });
    expect(guides()).toEqual([]);
  });

  it('knows where a node with another origin is', async () => {
    const { hold, at } = await open(OnFlow, ({ nodeOrigin }) => {
      nodeOrigin.set([0.5, 0.5]);
    });
    await hold({ x: 208, y: 100 });
    expect(at('a')).toEqual({ x: 211, y: 100 });
  });

  it('stays on the grid, and shows what is in line there', async () => {
    const { hold, move, at, guides } = await open(OnFlow, ({ nodes, grid }) => {
      nodes.set([node('a', 0, 0), node('b', 203, 207), node('c', 300, 400, { width: 77 })]);
      grid.set(true);
    });
    await hold({ x: 202, y: 100 });
    expect(at('a')).toEqual({ x: 200, y: 100 });
    expect(guides()).toEqual([]);
    await move({ x: 301, y: 100 });
    expect(at('a')).toEqual({ x: 300, y: 100 });
    expect(guides()).toEqual(['300,100L300,440']);
  });

  it('is limited by the extent of the flow, and shows no guide where the node cannot go', async () => {
    const { hold, at, guides } = await open(OnFlow, ({ nodes, nodeExtent }) => {
      nodes.set([node('a', 0, 0), node('b', 211, 207, { width: 77 })]);
      nodeExtent.set([
        [0, 0],
        [359, 600],
      ]);
    });
    await hold({ x: 209, y: 164 });
    // 211 would end at 361. The other axis is free.
    expect(at('a')).toEqual({ x: 209, y: 167 });
    expect(guides()).toEqual(['209,207L359,207']);
  });

  it('is limited by the extent of the parent', async () => {
    const { hold, at, guides } = await open(OnFlow, ({ nodes }) => {
      nodes.set([
        node('group', 0, 0, { width: 300, height: 200 }),
        node('a', 20, 20, { parentId: 'group', extent: 'parent' }),
        node('b', 152, 300, { width: 77 }),
      ]);
    });
    // The line at 152 is the nearest one, and too far to the right.
    await hold({ x: 133, y: 33 });
    expect(at('a')).toEqual({ x: 150, y: 53 });
    // Where the group holds it, it is in line with the centre and the right side.
    expect(guides()).toEqual(['150,0L150,200', '300,0L300,200']);
  });

  it('goes on while the viewport pans by itself', async () => {
    const { flow, hold, at, guides } = await open(OnFlow, ({ nodes }) => {
      nodes.set([node('a', 0, 0), node('b', 1000, 207)]);
    });
    flow.runtime.viewport.panBy({ x: 0, y: 0 });
    await hold({ x: 720, y: 100 });
    const seen: number[] = [];
    for (let frame = 0; frame < 40 && !seen.includes(1000); frame += 1) {
      await flow.advance(16);
      seen.push(at('a').x);
      if (at('a').x === 1000) expect(guides()).toContain('1000,100L1000,247');
    }
    expect(flow.viewport().x).toBeLessThan(0);
    expect(seen).toContain(1000);
  });

  it('leaves the arrow keys alone', async () => {
    const { flow, at, guides } = await open(OnFlow, ({ nodes }) => {
      nodes.set([node('a', 211, 0, { selected: true }), node('b', 211, 207)]);
    });
    flow.node('a').element.focus();
    await flow.press('ArrowRight');
    expect(at('a').x).toBeGreaterThan(211);
    expect(at('a').x - 211).toBeLessThanOrEqual(5);
    expect(guides()).toEqual([]);
  });

  it('does not run without the directive', async () => {
    const { hold, at, root } = await open(Without);
    await hold({ x: 208, y: 100 });
    expect(at('a').x).toBe(208);
    expect(root.querySelector('.wl-helper-lines')).toBeNull();
  });
});

describe('the guides', () => {
  it('are hidden from assistive technology and let the pointer through', async () => {
    const { hold, root } = await open(OnFlow);
    await hold({ x: 208, y: 100 });
    const guide = root.querySelector<SVGElement>('.angular-flow__viewport .wl-helper-lines');
    expect(guide?.getAttribute('aria-hidden')).toBe('true');
    expect(guide?.style.pointerEvents).toBe('none');
  });

  it('move with the viewport and are as thin at every zoom', async () => {
    const { flow, hold, root } = await open(OnFlow);
    await flow.zoom(0.5, { x: 0, y: 0 });
    await hold({ x: 209, y: 100 });
    expect(root.querySelector('.wl-helper-lines path')?.getAttribute('stroke-width')).toBe('2');
  });

  it('are gone when the pointer is taken away, and so is the snap', async () => {
    const { flow, hold, at, guides } = await open(OnFlow);
    await hold({ x: 208, y: 100 });
    expect(guides()).toHaveLength(2);
    flow.driver.cancel();
    await flow.settle();
    expect(guides()).toEqual([]);
    expect(at('a')).toEqual({ x: 0, y: 0 });
  });

  it('stay with a drag that Escape does not end, and go with it', async () => {
    const { flow, hold, drop, guides } = await open(OnFlow);
    await hold({ x: 208, y: 100 });
    await flow.press('Escape');
    expect(flow.runtime.interaction.dragging()).toBe(true);
    expect(guides()).toHaveLength(2);
    await drop();
    expect(guides()).toEqual([]);
  });

  it('go with the flow', async () => {
    const { page, fixture, hold, root } = await open(OnFlow);
    await hold({ x: 208, y: 100 });
    page.shown.set(false);
    await fixture.whenStable();
    expect(root.childElementCount).toBe(0);
    page.shown.set(true);
    await fixture.whenStable();
    expect(root.querySelector('.wl-helper-lines')).toBeNull();
  });

  it('are gone when the node is, and when something else has moved it', async () => {
    const { flow, hold, guides } = await open(OnFlow);
    const end = flow.runtime.transactions.intercept((changes, next) => {
      const nodeChanges = changes.nodeChanges.map((change) =>
        change.type === 'position' && change.position
          ? { ...change, position: { x: change.position.x, y: 12 } }
          : change,
      );
      next({ ...changes, nodeChanges });
    });
    await hold({ x: 208, y: 169 });
    // In line on x still, and not on y.
    expect(guides()).toEqual(['211,12L211,247', '361,12L361,247']);
    end();
    flow.runtime.nodes.setNodes((all) => all.filter(({ id }) => id !== 'a'));
    await flow.settle();
    expect(guides()).toEqual([]);
  });
});

describe('a resize', () => {
  /** `a` is at 0, 0 with 150 by 40; `b` has edges at 211, 361, 207 and 247. */
  it.each([
    ['right', { x: 58, y: 0 }, { x: 0, y: 0, width: 211, height: 40 }],
    ['bottom', { x: 0, y: 164 }, { x: 0, y: 0, width: 150, height: 207 }],
    ['bottom-right', { x: 58, y: 164 }, { x: 0, y: 0, width: 211, height: 207 }],
  ] as const)('snaps the %s side', async (control, delta, expected) => {
    const { pull, drop, flow, guides, steps, page } = await open(OnFlow, (page) => {
      page.control.set(control);
    });
    await pull(delta);
    expect(flow.node('a').bounds()).toEqual(expected);
    expect(guides().length).toBeGreaterThan(0);
    await drop();
    expect(flow.node('a').bounds()).toEqual(expected);
    // The last change of the gesture has a size of its own.
    expect(page.nodes()[0]).toMatchObject({ measured: { width: expected.width, height: expected.height } });
    expect(page.nodes()[0]).toMatchObject({ width: expected.width, height: expected.height, resizing: false });
    expect(guides()).toEqual([]);
    expect(steps).toHaveLength(1);
  });

  it.each([
    ['left', { x: -87, y: 0 }, { x: 361, y: 500, width: 239, height: 40 }],
    ['top', { x: 0, y: -250 }, { x: 450, y: 247, width: 150, height: 293 }],
    ['top-left', { x: -87, y: -250 }, { x: 361, y: 247, width: 239, height: 293 }],
  ] as const)('snaps the %s side and holds the opposite one', async (control, delta, expected) => {
    const { pull, drop, flow, guides } = await open(OnFlow, ({ nodes, control: position }) => {
      nodes.set([node('a', 450, 500), node('b', 211, 207)]);
      position.set(control);
    });
    await pull(delta);
    expect(flow.node('a').bounds()).toEqual(expected);
    expect(guides().length).toBeGreaterThan(0);
    await drop();
    expect(flow.node('a').bounds()).toEqual(expected);
  });

  it('comes back from a line on one axis while the other one goes on', async () => {
    const { flow, pull, move } = await open(OnFlow, ({ nodes, control }) => {
      nodes.set([node('a', 450, 500), node('b', 211, 207)]);
      control.set('bottom-left');
    });
    await pull({ x: -87, y: 30 });
    expect(flow.node('a').bounds()).toEqual({ x: 361, y: 500, width: 239, height: 70 });
    // The gesture tells no position here: its left side is where it was.
    flow.driver.keyDown('Alt');
    await move({ x: -87, y: 40 });
    expect(flow.node('a').bounds()).toEqual({ x: 363, y: 500, width: 237, height: 80 });
    flow.driver.keyUp('Alt');
    await move({ x: -87, y: 50 });
    expect(flow.node('a').bounds()).toEqual({ x: 361, y: 500, width: 239, height: 90 });
  });

  it('keeps the children where they are when the left side snaps', async () => {
    const { flow, pull, drop, move } = await open(OnFlow, ({ nodes, control }) => {
      nodes.set([
        node('a', 450, 500, { width: 300, height: 200 }),
        node('child', 20, 30, { parentId: 'a' }),
        node('b', 211, 207),
      ]);
      control.set('left');
    });
    await pull({ x: -87, y: 0 });
    expect(flow.node('a').bounds().x).toBe(361);
    expect(flow.node('child').bounds()).toMatchObject({ x: 470, y: 530 });
    await move({ x: -60, y: 0 });
    expect(flow.node('a').bounds().x).toBe(390);
    expect(flow.node('child').bounds()).toMatchObject({ x: 470, y: 530 });
    await move({ x: -91, y: 0 });
    await drop();
    expect(flow.node('a').bounds().x).toBe(361);
    expect(flow.node('child').bounds()).toMatchObject({ x: 470, y: 530 });
  });

  it('tells the outputs of the control the size with the snap, and does not pass its limits', async () => {
    const { flow, page, pull, drop, guides } = await open(OnFlow, ({ control }) => {
      control.set('right');
    });
    await pull({ x: 58, y: 0 });
    await drop();
    expect(page.sizes.splice(0)).toEqual(['to 211', 'end 211']);
    page.nodes.set([node('a', 0, 0), node('b', 211, 207)]);
    page.maxWidth.set(209);
    await flow.settle();
    await pull({ x: 58, y: 0 });
    expect(flow.node('a').bounds().width).toBe(209);
    expect(guides()).toEqual([]);
    await drop();
    expect(page.sizes).toEqual(['to 209', 'end 209']);
  });

  it('works with another origin', async () => {
    const { flow, pull, drop } = await open(OnFlow, ({ nodes, nodeOrigin, control }) => {
      nodeOrigin.set([0.5, 0.5]);
      nodes.set([node('a', 75, 20), node('b', 286, 227)]);
      control.set('right');
    });
    await pull({ x: 58, y: 0 });
    await drop();
    expect(flow.node('a').bounds()).toEqual({ x: 0, y: 0, width: 211, height: 40 });
    expect(flow.node('a').position()).toEqual({ x: 105.5, y: 20 });
  });

  it('keeps the ratio', async () => {
    const { flow, pull } = await open(OnFlow, ({ nodes, keepAspectRatio }) => {
      nodes.set([node('a', 0, 0, { width: 150, height: 75 }), node('b', 211, 307)]);
      keepAspectRatio.set(true);
    });
    await pull({ x: 58, y: 29 });
    const { width, height } = flow.node('a').bounds();
    expect(width).toBe(211);
    expect(height).toBeCloseTo(105.5);
  });

  it('changes one dimension only where the control does', async () => {
    const { page, flow, pull, drop } = await open(OnFlow, ({ direction }) => {
      direction.set('horizontal');
    });
    await pull({ x: 58, y: 165 });
    await drop();
    expect(flow.node('a').bounds()).toEqual({ x: 0, y: 0, width: 211, height: 40 });
    expect(page.nodes()[0]?.height).toBeUndefined();
  });

  it('is limited by the parent and by the children bound to it', async () => {
    const { flow, pull, move } = await open(OnFlow, ({ nodes, control }) => {
      nodes.set([
        node('group', 0, 0, { width: 300, height: 300 }),
        node('a', 20, 20, { parentId: 'group', extent: 'parent', width: 200, height: 100 }),
        node('child', 10, 10, { parentId: 'a', extent: 'parent' }),
        node('b', 178, 400, { width: 124 }),
      ]);
      control.set('right');
    });
    // The line at 302 is outside of the group, whose own edge is near enough too.
    await pull({ x: 79, y: 0 });
    expect(flow.node('a').bounds().width).toBe(280);
    // The child ends at 180, and the line at 178 is before that.
    await move({ x: -39, y: 0 });
    expect(flow.node('a').bounds().width).toBe(161);
  });

  it('makes no parent grow, and lets one grow that has to', async () => {
    const { flow, pull, move, drop, guides } = await open(OnFlow, ({ nodes, control }) => {
      nodes.set([
        node('group', 0, 0, { width: 300, height: 300 }),
        node('a', 20, 20, { parentId: 'group', expandParent: true, width: 200, height: 100 }),
        node('b', 303, 400),
      ]);
      control.set('right');
    });
    await pull({ x: 79, y: 0 });
    expect(flow.node('a').bounds().width).toBe(279);
    expect(flow.node('group').bounds().width).toBe(300);
    await move({ x: 100, y: 0 });
    expect(flow.node('group').bounds().width).toBe(320);
    expect(guides()).toEqual([]);
    await drop();
    expect(flow.node('a').bounds().width).toBe(300);
  });

  it('stays on the grid', async () => {
    const { flow, pull, guides } = await open(OnFlow, ({ nodes, grid, control }) => {
      nodes.set([node('a', 0, 0, { width: 160, height: 40 }), node('b', 203, 207), node('c', 240, 400)]);
      grid.set(true);
      control.set('right');
    });
    await pull({ x: 42, y: 0 });
    expect(flow.node('a').bounds().width % 20).toBe(0);
    expect(guides()).toEqual([]);
  });

  it('leaves no trace when the pointer is taken away', async () => {
    const { page, flow, pull, guides } = await open(OnFlow);
    const before = page.nodes()[0];
    await pull({ x: 58, y: 164 });
    expect(guides().length).toBeGreaterThan(0);
    flow.driver.cancel();
    await flow.settle();
    expect(guides()).toEqual([]);
    expect(page.nodes()[0]?.width).toBe(before?.width);
    expect(flow.node('a').bounds()).toEqual({ x: 0, y: 0, width: 150, height: 40 });
    // The next one begins anew.
    await pull({ x: 20, y: 0 });
    expect(flow.node('a').bounds()).toEqual({ x: 0, y: 0, width: 170, height: 40 });
  });
});

describe('a large flow', () => {
  it('visits the nodes above, below and beside the dragged one, and no other', async () => {
    // With a size and handles nothing has to be measured, so only what is in view is rendered.
    const sized = { width: 150, height: 40, handles: [] };
    const many = Array.from({ length: 5000 }, (_, index) =>
      node(`n${String(index)}`, (index % 100) * 211, Math.floor(index / 100) * 107, sized),
    );
    const { flow, hold, move, at } = await open(OnFlow, ({ nodes, culling }) => {
      culling.set(true);
      nodes.set([node('a', 2 * 211 + 90, 3 * 107 + 50, sized), ...many]);
    });
    await hold({ x: 0, y: 7 });
    const { spatial, nodes } = flow.runtime;
    const ask = vi.spyOn(spatial, 'nodesIn');
    const read = vi.spyOn(nodes, 'geometry');
    const wish = { x: 90 + 28, y: -48 };
    await move(wish);
    expect(at('a')).toEqual({ x: 3 * 211, y: 3 * 107 });

    // Two questions, and then the one of the renderer about what is in view.
    expect(ask).toHaveBeenCalledTimes(3);
    const visited = new Set(ask.mock.results.slice(0, 2).flatMap(({ value }) => value as string[]));
    const [x, y] = [3 * 211 - 3, 3 * 107 + 2];
    for (const id of visited) {
      const rect = flow.runtime.nodes.internalNode(id)?.internals.positionAbsolute ?? { x: NaN, y: NaN };
      const [across, down] = [Math.abs(rect.x - x), Math.abs(rect.y - y)];
      const isInColumn = across <= 150 + 5 && down <= 40 + 400;
      const isInRow = across <= 150 + 400 && down <= 40 + 5;
      expect(isInColumn || isInRow, id).toBe(true);
    }
    // Eight rows of one or two, and five beside each other.
    expect(visited.size).toBeGreaterThan(8);
    expect(visited.size).toBeLessThan(25);
    // Everybody who read a place in this frame, the renderer included.
    expect(new Set(read.mock.calls.map(([id]) => id)).size).toBeLessThan(60);
  });

  it('does not snap to a node without a size, which every answer of the index has', async () => {
    const { hold, at, guides } = await open(OnFlow, ({ nodes }) => {
      nodes.set([node('a', 0, 0), node('b', 211, 207, { width: 0, height: 0 })]);
    });
    await hold({ x: 208, y: 100 });
    expect(at('a').x).toBe(208);
    expect(guides()).toEqual([]);
  });
});

describe('a flow in a node of another one', () => {
  @Component({
    selector: 'app-inner',
    imports: [Wireloom],
    template: `<wire-loom id="inner" [(nodes)]="nodes" [(edges)]="edges" />`,
    encapsulation: ViewEncapsulation.None,
  })
  class Inner extends Without {}
  @Component({
    imports: [Inner, WlHelperLines, Wireloom],
    template: `<wire-loom wlHelperLines id="outer" [(nodes)]="nodes" [(edges)]="edges"><app-inner /></wire-loom>`,
    encapsulation: ViewEncapsulation.None,
  })
  class Nested extends Without {}

  it('has no helper lines of its own', async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Nested);
    const inner = FlowHarness.find(fixture, 'inner');
    await inner.settle();
    await inner.node('a').drag({ x: 208, y: 100 });
    expect(inner.node('a').position()).toEqual({ x: 208, y: 100 });
    const outer = FlowHarness.find(fixture, 'outer');
    await outer.node('a').drag({ x: 208, y: 100 });
    expect(outer.node('a').position()).toEqual({ x: 211, y: 100 });
  });
});
