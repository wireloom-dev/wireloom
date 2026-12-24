import { toDeclarations } from './declarations';

describe('toDeclarations', () => {
  it.each([
    ['nothing', undefined, {}],
    ['a string', 'color: red; border-left:1px solid', { color: 'red', 'border-left': '1px solid' }],
    [
      'a string with semicolons and comments in it',
      '/* a: b; */ background: url(data:image/png;base64,AAA=); content: "a;b" ; --gap : 4px',
      { background: 'url(data:image/png;base64,AAA=)', content: '"a;b"', '--gap': '4px' },
    ],
    ['names in camel case', { backgroundColor: 'red', WebkitUserSelect: 'none' }, dashed('background-color', 'red')],
    ['names in kebab case', { 'border-radius': 4 }, { 'border-radius': '4px' }],
    [
      'numbers, which are pixels unless the property takes a number',
      { width: 10, opacity: 0.5, zIndex: 3, lineHeight: 2, margin: 0, '--size': 5 },
      { width: '10px', opacity: '0.5', 'z-index': '3', 'line-height': '2', margin: '0', '--size': '5' },
    ],
    ['empty values, which are left out', { color: null, width: undefined, height: '', top: 1 }, { top: '1px' }],
  ])('reads %s', (_, style, expected) => {
    expect(toDeclarations(style)).toEqual(expected);
  });
});

function dashed(name: string, value: string): Record<string, string> {
  return { [name]: value, '-webkit-user-select': 'none' };
}
