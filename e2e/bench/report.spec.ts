import { expect, test } from '@playwright/test';
import type { Library, Sample } from './flow-page';
import { readOptions } from './options';
import {
  changes,
  checkBudgets,
  differences,
  quantile,
  summarise,
  toMarkdown,
  type Budgets,
  type Cell,
  type Report,
} from './report';

const sample = (frame: number, paints: number[] = [frame]): Sample => ({
  frame,
  script: frame / 2,
  paints,
  hiddenFrames: 0,
  heap: 1024 * 1024,
  listeners: 5,
  domNodes: 10,
});

const cell = (library: Library, frame: number, more: Partial<Cell> = {}): Cell => ({
  ...summarise({ scenario: 'pan', title: 'Pan', size: 1000, library }, [sample(frame)]),
  ...more,
});

const report = (cells: Cell[], more: Partial<Report> = {}): Report => ({
  date: '2026-01-02T03:04:05.678Z',
  commit: 'abc123',
  modified: false,
  machine: { processor: 'A processor', cores: 8, memoryGb: 16, system: 'An OS' },
  browser: 'Chromium 1',
  versions: { '@xyflow/react': '13' },
  settings: { rounds: 1, steps: 40, edges: 'svg' },
  cells,
  ...more,
});

const budgets: Budgets = {
  relative: [{ scenario: 'pan', sizes: [1000, 5000], metric: 'frame', max: 1 }],
  listeners: { scenario: 'first-render' },
  left: { bytes: 100, domNodes: 0, listeners: 0 },
};

test('a quantile lies between the two values around it', () => {
  expect(quantile([4, 1, 3, 2], 0.5)).toBe(2.5);
  expect(quantile([10, 0], 0.95)).toBeCloseTo(9.5);
  expect(() => quantile([], 0.5)).toThrow();
});

test('the numbers of a cell are medians over the rounds, so one bad round changes nothing', () => {
  const summary = summarise({ scenario: 'pan', title: 'Pan', size: 100, library: 'wireloom' }, [
    sample(2, [1, 2, 9]),
    sample(100, [100, 100, 100]),
    sample(4, [3, 4, 5]),
  ]);
  expect(summary).toMatchObject({ rounds: 3, frame: 4, script: 2, paint: 4, paint95: 100, spread: 0.5 });
  expect(summary.left).toBeUndefined();
});

test('one page with a hidden frame is not lost among the others', () => {
  const pages = [1, 0, 0, 0].map((hiddenFrames) => ({ ...sample(2, [1, 1]), hiddenFrames }));
  const { hiddenFrames } = summarise({ scenario: 'replace-all', title: '', size: 30, library: 'wireloom' }, pages);
  expect(hiddenFrames).toBe(0.125);
});

test.describe('a budget', () => {
  test('is a share of the number of React Flow, and only checked where both were measured', () => {
    expect(checkBudgets([cell('wireloom', 3), cell('react-flow', 2)], budgets)).toEqual([
      { budget: 'pan, 1000 nodes: frame at most 1.00 of React Flow', measured: '1.50', met: false },
    ]);
    expect(checkBudgets([cell('wireloom', 2), cell('react-flow', 2)], budgets)).toMatchObject([{ met: true }]);
    expect(checkBudgets([cell('wireloom', 3)], budgets)).toEqual([]);
  });

  test('wants the same number of listeners at every size', () => {
    const at = (size: number, listeners: number): Cell =>
      cell('wireloom', 1, { scenario: 'first-render', size, listeners });
    expect(checkBudgets([at(100, 5), at(1000, 5)], budgets)).toMatchObject([{ met: true }]);
    expect(checkBudgets([at(100, 5), at(1000, 6)], budgets)).toMatchObject([{ measured: '5, 6', met: false }]);
  });

  test('limits what a destroyed flow leaves behind', () => {
    const leaving = (bytes: number, domNodes: number): Cell =>
      cell('wireloom', 1, { scenario: 'leak', left: { bytes, domNodes, listeners: 0 } });
    expect(checkBudgets([leaving(100, 0)], budgets)).toMatchObject([{ met: true }]);
    expect(checkBudgets([leaving(101, 0)], budgets)).toMatchObject([{ met: false }]);
    expect(checkBudgets([leaving(0, 1)], budgets)).toMatchObject([{ met: false }]);
  });
});

test('two runs are compared cell by cell, and what makes them different is named', () => {
  const previous = report([cell('wireloom', 10)]);
  const next = report([cell('wireloom', 11), cell('react-flow', 1)], { browser: 'Chromium 2' });
  const [change, ...others] = changes(next, previous);
  expect(others).toEqual([]);
  expect(change?.by.frame).toBeCloseTo(0.1);
  expect(differences(next, previous)).toEqual(['browser']);
  expect(differences(previous, previous)).toEqual([]);
});

test.describe('the Markdown', () => {
  const measured = report([cell('wireloom', 3), cell('react-flow', 2)]);

  test('states where it comes from and where React Flow is faster', () => {
    const markdown = toMarkdown(measured, budgets);
    for (const text of ['abc123', 'A processor', 'Chromium 1', '@xyflow/react 13']) {
      expect(markdown).toContain(text);
    }
    expect(markdown).toContain('React Flow costs less per frame in 1 of 1: pan, 1000 (1.50).');
    expect(markdown).toContain('**not met**');
    expect(markdown).toContain('There is no previous run.');
  });

  test('has how long new nodes are waited for, when that was measured', () => {
    const wait = (library: Library, frame: number, hiddenFrames: number): Cell =>
      cell(library, frame, { scenario: 'first-render', size: 30, hiddenFrames });
    const latency = [wait('wireloom', 60, 1), wait('react-flow', 40, 0)];
    expect(toMarkdown({ ...measured, latency }, budgets)).toContain(
      '| first-render, 30 | 60.0 | 40.0 | 1.50 | 1.00 | 0.00 |',
    );
    expect(toMarkdown(measured, budgets)).not.toContain('Until new nodes are seen');
  });

  test('has the changes since the previous run, and warns when it was another machine', () => {
    const before = report([cell('wireloom', 2), cell('react-flow', 2)], {
      commit: 'def456',
      machine: { processor: 'Another', cores: 1, memoryGb: 1, system: 'An OS' },
    });
    const markdown = toMarkdown(measured, budgets, before);
    expect(markdown).toContain('commit def456');
    expect(markdown).toContain('Not comparable: not the same machine');
    expect(markdown).toContain('**+50.0 %**');
    expect(markdown).toContain('more than 5 percent in 1 of 2');
  });
});

test('unknown scenarios and impossible sizes are refused', () => {
  expect(readOptions(undefined)).toMatchObject({ sizes: [100, 1000, 5000, 10_000], edges: 'svg' });
  expect(readOptions('{"rounds":2}').rounds).toBe(2);
  expect(() => readOptions('{"scenarios":["nothing"]}')).toThrow('There is no scenario nothing');
  expect(() => readOptions('{"sizes":[0]}')).toThrow('positive');
});
