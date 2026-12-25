import { toAttributes } from './node-attributes';

describe('toAttributes', () => {
  it('writes values as React writes them', () => {
    expect(toAttributes(undefined)).toEqual({});
    expect(
      toAttributes({
        title: 'A task',
        tabIndex: -1,
        inert: true,
        spellCheck: false,
        'aria-hidden': false,
        'data-row': 3,
        'data-on': true,
        lang: null,
        dir: undefined,
      }),
    ).toEqual({
      title: 'A task',
      tabindex: '-1',
      inert: '',
      spellcheck: null,
      'aria-hidden': 'false',
      'data-row': '3',
      'data-on': 'true',
      lang: null,
      dir: null,
    });
  });

  it('leaves out what has a field of its own, what the flow owns, and code', () => {
    expect(
      toAttributes({
        id: 'x',
        style: 'color: red',
        class: 'a',
        className: 'b',
        draggable: true,
        contentEditable: true,
        onclick: 'alert(1)',
        onMouseEnter: 'alert(1)',
        innerHTML: '<b>',
        dangerouslySetInnerHTML: '<b>',
        'not a name': 1,
      }),
    ).toEqual({});
  });
});
