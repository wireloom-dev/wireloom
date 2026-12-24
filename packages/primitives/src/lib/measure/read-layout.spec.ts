import { readSize } from './read-layout';

describe('readSize', () => {
  it('takes the size of an SVG element from its rectangle and the zoom', () => {
    const element = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    element.getBoundingClientRect = () => new DOMRect(0, 0, 20, 10);
    expect(readSize(element, 2)).toEqual({ width: 10, height: 5 });
    expect(readSize(element)).toEqual({ width: 20, height: 10 });
  });
});
