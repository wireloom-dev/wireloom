import type { Renderer2 } from '@angular/core';

/** Attributes by name. `null` is no attribute. */
export type AttributeValues = Readonly<Record<string, string | null>>;

/** Makes these the classes and attributes the writer has set. What the application set itself stays. */
export type AttributeWriter = (classes: readonly string[], attributes: AttributeValues) => void;

/**
 * Makes a writer for the classes of an element, which writes only what differs from the last time. The same list as
 * before costs nothing.
 *
 * The first classes are added with one call: each call costs the browser a new class attribute, and with thousands
 * of handles that was the largest part of the first render.
 *
 * @param element - the element
 */
export function createClassWriter(element: Element): (classes: readonly string[]) => void {
  let classes: readonly string[] = [];
  return (next) => {
    if (next === classes) return;
    const gone = classes.filter((name) => !next.includes(name));
    const added = next.filter((name) => !classes.includes(name));
    if (gone.length > 0) element.classList.remove(...gone);
    if (added.length > 0) element.classList.add(...added);
    classes = next;
  };
}

/**
 * Makes a writer for the attributes of an element, which writes only what differs from the last time.
 *
 * @param element - the element
 * @param renderer - writes the attributes
 */
export function createValueWriter(element: Element, renderer: Renderer2): (attributes: AttributeValues) => void {
  let attributes: AttributeValues = {};
  return (nextAttributes) => {
    for (const name in attributes) if (!Object.hasOwn(nextAttributes, name)) renderer.removeAttribute(element, name);
    for (const name in nextAttributes) {
      const value = nextAttributes[name] ?? null;
      if (value === (attributes[name] ?? null)) continue;
      if (value === null) renderer.removeAttribute(element, name);
      else renderer.setAttribute(element, name, value);
    }
    attributes = nextAttributes;
  };
}

/**
 * Makes a writer for the classes and attributes of an element, which writes only what differs from the last time.
 *
 * @param element - the element
 * @param renderer - writes the attributes
 */
export function createAttributeWriter(element: Element, renderer: Renderer2): AttributeWriter {
  const writeClasses = createClassWriter(element);
  const writeValues = createValueWriter(element, renderer);
  return (classes, attributes) => {
    writeClasses(classes);
    writeValues(attributes);
  };
}
