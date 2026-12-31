import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { lookIssues, lookSchemas, validateSchema } from './index.js';

const style = (declarations: object) => lookIssues('node', { style: declarations });

describe('lookIssues', () => {
  it.each([
    ['background', '#ff6b4f'],
    ['background', 'linear-gradient(90deg, rgb(255 0 0 / 50%), var(--mine))'],
    ['border-color', 'color-mix(in srgb, red 20%, transparent)'],
    ['border', '2px solid hsl(200, 50%, 40%)'],
    ['borderRadius', 12],
    ['padding', 'calc((1px + 2px) * 2)'],
    ['strokeDasharray', '6 3'],
    ['--xy-handle-background-color', 'teal'],
    ['color', null],
  ])('lets %s be %j', (name, value) => {
    expect(style({ [name]: value })).toEqual([]);
  });

  it.each([
    ['background', 'url(https://example.com/?a)', 'url()'],
    ['background', 'URL(x)', 'URL()'],
    ['background', String.raw`\75rl(x)`, '75rl()'],
    ['background', 'image-set("a.png" 1x)', 'image-set()'],
    ['background', 'image-set(a 1x)', 'image-set()'],
    ['color', 'red; position: fixed', 'only'],
    ['color', 'red}', 'only'],
    ['color', 'red /* a */', 'only'],
    ['background', 'rgb(1 2 3', 'bracket'],
    ['background', ')(', 'bracket'],
    ['color', 'a'.repeat(201), 'at most 200'],
    ['color', { a: 1 }, 'must be'],
    ['position', 'fixed', 'not a property'],
    ['transform', 'none', 'not a property'],
    ['zIndex', 9, 'not a property'],
    ['--mine', 'red', 'not a property'],
    ['__proto__x', 'red', 'not a property'],
  ])('refuses that %s is %j', (name, value, message) => {
    expect(style({ [name]: value })).toEqual([
      { path: `/style/${name}`, message: expect.stringContaining(message) as string },
    ]);
  });

  it('never lets a value through that could load something or end its declaration', () => {
    const parts = ['url', 'rgb', 'image', '(', ')', '"', "'", '\\', ';', ':', '/', '*', '@', 'red', ' ', '-', '}'];
    const values = fc.array(fc.constantFrom(...parts)).map((all) => all.join(''));
    void fc.assert(
      fc.property(values, (background) => {
        if (style({ background }).length > 0) return;
        expect(background).not.toMatch(/["'\\;:@}]|\/\*|(url|image)\(/);
      }),
    );
  });

  it('refuses a style that is a text, and says nothing about other fields', () => {
    expect(lookIssues('edge', { style: 'color: red' })).toEqual([
      { path: '/style', message: expect.stringContaining('must be') as string },
    ]);
    expect(lookIssues('edge', { label: 1, class: 'a', style: undefined, labelStyle: null })).toEqual([]);
  });

  it('checks the arrow heads: a known form, and a colour', () => {
    const end = (markerEnd: unknown) => lookIssues('edge', { markerEnd }).map(({ path }) => path);
    expect(end({ type: 'arrowclosed', color: 'red', width: 20 })).toEqual([]);
    expect(end(null)).toEqual([]);
    expect(end('my-marker')).toEqual(['/markerEnd']);
    expect(end({ type: 'circle' })).toEqual(['/markerEnd/type']);
    expect(end({ type: 'arrow', color: 'url(x)' })).toEqual(['/markerEnd/color']);
    expect(end({ type: 'arrow', orient: 'auto' })).toEqual(['/markerEnd/orient']);
  });

  it('checks the shape of the line and of the background of its label by their schemas', () => {
    const shape = { labelBgPadding: [4, 8], labelBgBorderRadius: 6, pathOptions: { borderRadius: 12 } };
    expect(lookIssues('edge', shape)).toEqual([]);
    const wrong = { labelBgPadding: [4], labelBgBorderRadius: 'url(x)', pathOptions: { bend: 1 } };
    expect(lookIssues('edge', wrong).map(({ path }) => path)).toEqual([
      '/labelBgPadding',
      '/labelBgBorderRadius',
      '/pathOptions/bend',
    ]);
  });

  it('has schemas a tool can use', () => {
    for (const schema of Object.values({ ...lookSchemas.node, ...lookSchemas.edge })) {
      expect(validateSchema(schema)).toEqual([]);
      expect(schema.description).toBeTruthy();
    }
  });
});
