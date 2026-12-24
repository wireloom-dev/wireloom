import { MarkerType, type Edge } from '@wireloom/kernel';
import { appearanceOf } from './appearance';

const edge = (look: Partial<Edge> = {}): Edge => ({ id: 'e', source: 'a', target: 'b', ...look });
const read = (look: Partial<Edge>, markerColor: string | null = null) => appearanceOf(edge(look), markerColor);

describe('what the canvas can draw', () => {
  it('leaves everything to the theme that an edge does not say', () => {
    expect(read({})).toMatchObject({ stroke: undefined, width: undefined, opacity: 1, dash: [], animated: false });
    expect(read({})).toMatchObject({ start: undefined, end: undefined, label: undefined });
  });

  it('reads the style of a line, in either spelling', () => {
    expect(
      read({ style: { stroke: 'rgb(1, 2, 3)', 'stroke-width': ' 2.5px', 'stroke-dasharray': '4, 2 1px', opacity: 3 } }),
    ).toMatchObject({ stroke: 'rgb(1, 2, 3)', width: 2.5, dash: [4, 2, 1], opacity: 1 });
    expect(read({ style: { strokeWidth: 0, strokeDasharray: 'none', opacity: -1 }, animated: true })).toMatchObject({
      width: 0,
      dash: [],
      opacity: 0,
    });
    expect(read({ style: { strokeDasharray: '0 0', stroke: undefined } })).toMatchObject({ dash: [] });
    expect(read({ animated: true })).toMatchObject({ dash: [5], animated: true });
  });

  it('gives edges one key when they look the same without their markers', () => {
    const arrow = { markerEnd: { type: MarkerType.Arrow } };
    expect(read(arrow)?.key).toBe(read({})?.key);
    expect(read({ selected: true })?.key).not.toBe(read({})?.key);
    expect(read({ style: { stroke: 'red' } })?.key).not.toBe(read({})?.key);
  });

  it('reads markers with the colour of the flow, or of the theme without one', () => {
    const markerEnd = { type: MarkerType.ArrowClosed };
    expect(read({ markerEnd })?.end).toMatchObject({ color: undefined, filled: true, angle: undefined });
    expect(read({ markerEnd }, '#abc')?.end).toMatchObject({ color: '#abc' });
    expect(read({ markerEnd: { ...markerEnd, orient: '90', color: 'red' } }, '#abc')?.end).toMatchObject({
      color: 'red',
      angle: 90,
    });
    expect(read({ markerStart: { type: 'star' as MarkerType } })).toMatchObject({ start: undefined });
  });

  it('reads labels', () => {
    expect(read({ label: 'yes' })?.label).toEqual({
      text: 'yes',
      background: { color: undefined, opacity: 1 },
      padding: [2, 4],
      radius: 2,
    });
    expect(
      read({
        label: 'yes',
        labelStyle: { fill: 'red', fontSize: '12px', fontWeight: 700 },
        labelBgStyle: { fill: 'blue', fillOpacity: 0.5, opacity: 0.5, color: 'var(--x)' },
        labelBgPadding: [1, 2],
        labelBgBorderRadius: 0,
      })?.label,
    ).toEqual({
      text: 'yes',
      color: 'red',
      fontSize: 12,
      fontWeight: '700',
      background: { color: 'blue', opacity: 0.25 },
      padding: [1, 2],
      radius: 0,
    });
    expect(read({ label: 'yes', labelShowBg: false })?.label?.background).toBeUndefined();
  });

  it.each<[string, Partial<Edge>]>([
    ['a class', { class: 'mine' }],
    ['attributes of its element', { domAttributes: { title: 'x' } }],
    ['CSS as a text', { style: 'stroke: red' }],
    ['a property it does not know', { style: { strokeLinecap: 'round' } }],
    ['a variable', { style: { stroke: 'var(--mine)' } }],
    ['a colour of the scheme', { style: { stroke: 'light-dark(#000, #111)' } }],
    ['a colour that comes from around it', { style: { stroke: 'currentColor' } }],
    ['a colour that is no text', { style: { stroke: 7 } }],
    ['a width in another unit', { style: { strokeWidth: '1em' } }],
    ['an opacity that is no number', { style: { opacity: '50%' } }],
    ['a faded line with a marker', { style: { opacity: 0.5 }, markerStart: { type: MarkerType.Arrow } }],
    ['a marker with a variable', { markerEnd: { type: MarkerType.Arrow, color: 'var(--mine)' } }],
    ['a font weight that depends on another', { label: 'x', labelStyle: { fontWeight: 'bolder' } }],
  ])('leaves %s to SVG', (_, look) => {
    expect(read(look)).toBeNull();
  });

  it('reads an edge once, and again for another colour of the markers', () => {
    const one = edge({ markerEnd: { type: MarkerType.Arrow } });
    const look = appearanceOf(one, 'red');
    expect(appearanceOf(one, 'red')).toBe(look);
    expect(appearanceOf(one, 'blue')?.end?.color).toBe('blue');
  });

  it('does not hide an error of the application', () => {
    const broken = edge();
    Object.defineProperty(broken, 'style', {
      get: () => {
        throw new TypeError('mine');
      },
    });
    expect(() => appearanceOf(broken, null)).toThrow('mine');
  });
});
