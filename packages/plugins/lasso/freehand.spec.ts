import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { Wireloom, withIdFactory, provideWireloom, type Node } from '@wireloom/core';
import { Drawing, around, open } from './lasso-page.test-d';
import { WlFreehand, WlLasso, freehandNodeTypes } from './public-api';

type Opened = Awaited<ReturnType<typeof open<Drawing>>>;

const zigzag = [
  { x: 100, y: 200 },
  { x: 150, y: 260 },
  { x: 200, y: 200 },
  { x: 260, y: 240 },
];

describe('a freehand stroke', () => {
  it('is a node whose place and size come from its points, added as one step', async () => {
    const opened = await open(Drawing);
    const { driver, flow, root } = opened;
    const before = flow.viewport();
    opened.draw(zigzag);
    await flow.settle();
    expect(opened.line()?.getAttribute('d')).toContain('M100,200 ');
    expect(opened.strokes()).toEqual([]);
    expect(opened.steps).toEqual([]);
    driver.up();
    await flow.settle();
    expect(opened.line()).toBeNull();
    expect(flow.viewport()).toEqual(before);
    expect(opened.steps).toHaveLength(1);
    expect(opened.strokes()).toMatchObject([
      {
        position: { x: 98, y: 198 },
        width: 164,
        height: 64,
        connectable: false,
        data: {
          color: '#d33',
          width: 4,
          points: [
            [2, 2],
            [52, 62],
            [102, 2],
            [162, 42],
          ],
        },
      },
    ]);
    const stroke = root.querySelector('wl-freehand-node');
    expect(stroke?.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 164 64');
    expect(stroke?.querySelector('.wl-freehand-line')?.getAttribute('stroke')).toBe('#d33');
    expect(stroke?.querySelector('.wl-freehand-line')?.getAttribute('d')).toBe('M2,2 L52,62 L102,2 L162,42');
  });

  it('is a step of its own, whose inverse removes it: what one undo of a history does', async () => {
    const opened = await open(Drawing);
    await opened.drawn(zigzag);
    await opened.drawn(around(400, 200, 500, 300));
    expect(opened.steps.map(({ meta }) => [meta.origin, meta.label])).toEqual([
      ['user', 'freehand'],
      ['user', 'freehand'],
    ]);
    opened.flow.runtime.transactions.commit(opened.steps[1]?.inverse ?? {}, { origin: 'history' });
    await opened.flow.settle();
    expect(opened.strokes()).toMatchObject([{ position: { x: 98, y: 198 } }]);
  });

  it('is saved and loaded with the flow', async () => {
    const opened = await open(Drawing);
    await opened.drawn(zigzag);
    const saved = JSON.stringify(opened.page.nodes());
    TestBed.resetTestingModule();
    const loaded = await open(Drawing, (page) => {
      page.nodes.set(JSON.parse(saved) as Node[]);
    });
    expect(loaded.root.querySelector('.wl-freehand-line')?.getAttribute('d')).toBe('M2,2 L52,62 L102,2 L162,42');
  });

  it('is not drawn from data that is none, and survives data that is partly wrong', async () => {
    const broken = [
      {},
      { points: 'M0,0' },
      { points: [[0, 0]] },
      {
        points: [
          [0, 0],
          [1, null],
        ],
      },
    ];
    const opened = await open(Drawing, (page) => {
      page.nodes.set([
        ...broken.map((data, index) => ({ id: String(index), type: 'freehand', position: { x: 0, y: 0 }, data })),
        {
          id: 'odd',
          type: 'freehand',
          position: { x: 0, y: 0 },
          data: {
            points: [
              [0, 0],
              [10, 10],
            ],
            color: 7,
            width: -1,
          },
        },
      ]);
      page.edges.set([]);
    });
    const lines = opened.root.querySelectorAll('.wl-freehand-line');
    expect(lines).toHaveLength(1);
    expect(lines[0]?.getAttribute('stroke')).toBe('currentColor');
    expect(lines[0]?.getAttribute('stroke-width')).toBe('1');
  });

  it('is not drawn by a click', async () => {
    const opened = await open(Drawing);
    opened.driver.click({ x: 100, y: 200 });
    await opened.flow.settle();
    expect(opened.strokes()).toEqual([]);
    expect(opened.steps).toEqual([]);
  });

  it('goes over a node without moving it, and keeps out of nodrag, the selection key and the pan', async () => {
    const opened = await open(Drawing);
    const { driver, flow, root } = opened;
    const node = root.querySelector('[data-id="a"]');
    if (!node) throw new Error('No node.');
    driver.drag({ x: 20, y: 20 }, { x: 120, y: 90 }, { on: node });
    await flow.settle();
    expect(opened.strokes()).toHaveLength(1);
    expect(opened.page.nodes()[0]?.position).toEqual({ x: 0, y: 0 });

    node.classList.add('nodrag');
    driver.drag({ x: 20, y: 20 }, { x: 120, y: 90 }, { on: node });
    driver.drag({ x: 100, y: 200 }, { x: 200, y: 300 }, { button: 1 });
    driver.keyDown('Shift');
    driver.drag({ x: 100, y: 300 }, { x: 200, y: 400 });
    driver.keyUp('Shift');
    await flow.settle();
    expect(opened.strokes()).toHaveLength(1);
  });

  it('leaves a handle to the connection', async () => {
    const opened = await open(Drawing);
    await opened.flow.connect({ source: 'a', target: 'o' });
    expect(opened.page.edges()).toHaveLength(2);
    expect(opened.strokes()).toEqual([]);
  });

  it('gives the node drag back when the pen is put away', async () => {
    const opened = await open(Drawing);
    opened.page.pen.set(false);
    await opened.flow.settle();
    await opened.flow.node('a').drag({ x: 40, y: 30 });
    expect(opened.page.nodes()[0]?.position).toEqual({ x: 40, y: 30 });
    expect(opened.strokes()).toEqual([]);
  });

  it('never takes a pointer that another gesture holds', async () => {
    const opened = await open(Drawing);
    const { driver, flow } = opened;
    driver.down({ x: 100, y: 300 }, { button: 1 });
    driver.move({ x: 150, y: 300 });
    expect(flow.runtime.interaction.active()).toEqual(['pane-pan']);
    driver.down({ x: 300, y: 300 }, { pointerId: 2 });
    driver.move({ x: 350, y: 350 }, { pointerId: 2 });
    expect(flow.runtime.interaction.active()).toEqual(['pane-pan']);
    driver.up({ pointerId: 2 });
    driver.up();
    await flow.settle();
    expect(opened.strokes()).toEqual([]);
  });

  it('has the pointer of a press that the lasso would take as well', async () => {
    @Component({
      imports: [WlFreehand, WlLasso, Wireloom],
      template: `<wire-loom wlFreehand wlLasso lassoMode="complement" [nodeTypes]="types" [(nodes)]="nodes" />`,
    })
    class Both extends Drawing {}
    const opened = await open(Both);
    opened.draw(around(-20, -20, 800, 100));
    expect(opened.flow.runtime.interaction.active()).toEqual(['freehand']);
    opened.driver.up();
    await opened.flow.settle();
    expect(opened.selected()).toEqual([]);
    expect(opened.strokes()).toHaveLength(1);
  });

  it('asks the id factory of the application, and does not take an id twice', async () => {
    let next = 0;
    const opened = await open(Drawing, undefined, [
      provideWireloom(withIdFactory((kind) => (next++ === 0 ? 'a' : `${kind}-${String(next)}`))),
    ]);
    await opened.drawn(zigzag);
    expect(opened.strokes()[0]?.id).toMatch(/^freehand-/);
    await opened.drawn(zigzag);
    expect(opened.strokes()[1]?.id).toBe('node-2');
  });

  const ways: Record<string, (opened: Opened) => void> = {
    Escape: ({ driver }) => {
      driver.press('Escape');
    },
    'a pointer the browser cancels': ({ driver }) => {
      driver.cancel();
    },
    'a second finger': ({ driver }) => {
      driver.down({ x: 100, y: 300 }, { pointerId: 2, pointerType: 'touch' });
    },
    'the pen being put away': ({ page }) => {
      page.pen.set(false);
      TestBed.tick();
    },
    'the flow going': ({ page }) => {
      page.shown.set(false);
      TestBed.tick();
    },
  };

  it.each(Object.entries(ways))('that is given up by %s leaves no trace', async (_name, give) => {
    const opened = await open(Drawing);
    opened.draw(zigzag);
    give(opened);
    // A flow that is gone takes no more samples.
    if (opened.page.shown()) opened.driver.up();
    await opened.flow.settle();
    expect(opened.strokes()).toEqual([]);
    expect(opened.steps).toEqual([]);
    expect(opened.line()).toBeNull();
  });

  it('can be drawn with the node types spread beside those of the application', () => {
    expect(Object.keys({ ...freehandNodeTypes })).toEqual(['freehand']);
  });
});
