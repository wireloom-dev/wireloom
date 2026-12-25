import type { Renderer2 } from '@angular/core';
import { createAttributeWriter, createClassWriter } from './attribute-writer';

function setup() {
  const element = document.createElement('div');
  element.className = 'own';
  const renderer = {
    setAttribute: vi.fn((target: Element, name: string, value: string) => {
      target.setAttribute(name, value);
    }),
    removeAttribute: vi.fn((target: Element, name: string) => {
      target.removeAttribute(name);
    }),
  };
  const add = vi.spyOn(element.classList, 'add');
  const remove = vi.spyOn(element.classList, 'remove');
  return { element, renderer, add, remove, write: createAttributeWriter(element, renderer as unknown as Renderer2) };
}

describe('createAttributeWriter', () => {
  it('adds all classes with one call, and writes nothing that is there', () => {
    const { element, renderer, add, remove, write } = setup();
    write(['a', 'b', 'c'], { x: '1', y: null });
    expect(element.className).toBe('own a b c');
    expect(add).toHaveBeenCalledTimes(1);
    expect(renderer.setAttribute).toHaveBeenCalledTimes(1);
    write(['a', 'b', 'c'], { x: '1', y: null });
    expect(add).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
    expect(renderer.setAttribute).toHaveBeenCalledTimes(1);
    expect(renderer.removeAttribute).not.toHaveBeenCalled();
  });

  it('takes back what is gone, and keeps what is not its own', () => {
    const { element, write } = setup();
    write(['a', 'b'], { x: '1', y: '2', z: '3' });
    write(['b', 'c'], { x: '4', y: null });
    expect([...element.classList]).toEqual(['own', 'b', 'c']);
    expect(element.getAttribute('x')).toBe('4');
    expect(element.hasAttribute('y')).toBe(false);
    expect(element.hasAttribute('z')).toBe(false);
  });
});

describe('createClassWriter', () => {
  it('does not look into the list it has written last', () => {
    const { element } = setup();
    const write = createClassWriter(element);
    const classes = ['a', 'b'];
    write(classes);
    const includes = vi.spyOn(classes, 'includes');
    write(classes);
    expect(includes).not.toHaveBeenCalled();
    write(['b']);
    expect(element.className).toBe('own b');
  });
});
