import { describe, expect, it } from 'vitest';
import { typeIssues, type DescribedType } from './index.js';

const label = { type: 'string' } as const;
const types: DescribedType[] = [
  { type: 'default' },
  { type: 'task', data: { type: 'object', properties: { label, icon: label }, required: ['label'] } },
  { type: 'free', data: { type: 'object', additionalProperties: true } },
];
const paths = (wanted: object, current?: { type?: string; data: Record<string, unknown> }) =>
  typeIssues(types, wanted, current).map(({ path }) => path);

describe('typeIssues', () => {
  it('knows the types there are; an element without one is a default one', () => {
    expect(paths({})).toEqual([]);
    expect(typeIssues(types, { type: 'tsk' })).toEqual([
      { path: '/type', message: 'is not a type of this diagram, which has "default", "task", "free"' },
    ]);
    expect(typeIssues([{ type: 'task' }], {})).toHaveLength(1);
  });

  it('checks all the data of a new element, and only what a change names', () => {
    expect(paths({ type: 'task' })).toEqual(['/data/label']);
    expect(paths({ type: 'task', data: { label: 'A' } })).toEqual([]);
    const task = { type: 'task', data: { label: 'A' } };
    expect(paths({ data: { icon: 'star' } }, task)).toEqual([]);
    expect(paths({ data: { icon: 1 } }, task)).toEqual(['/data/icon']);
    expect(paths({ data: { any: 1 } }, { type: 'free', data: {} })).toEqual([]);
  });

  it('checks what the element has with what is new when it gets another type', () => {
    expect(paths({ type: 'task' }, { data: { label: 'A' } })).toEqual([]);
    expect(paths({ type: 'task', data: { icon: 'star' } }, { data: {} })).toEqual(['/data/label']);
  });

  it('leaves an element alone that the application made with a type nobody draws', () => {
    expect(paths({ type: 'mine', data: { a: 1 } }, { type: 'mine', data: {} })).toEqual([]);
    expect(paths({ type: 'other' }, { type: 'mine', data: {} })).toEqual(['/type']);
  });
});
