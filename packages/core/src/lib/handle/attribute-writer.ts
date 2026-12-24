import type { Renderer2 } from '@angular/core';

/** Attributes by name. `null` is no attribute. */
export type AttributeValues = Readonly<Record<string, string | null>>;

/** Makes these the classes and attributes the writer has set. What the application set itself stays. */
export type AttributeWriter = (classes: readonly string[], attributes: AttributeValues) => void;

/**
 * Makes a writer for the classes and attributes of an element, which writes only what differs from the last time.
 *
 * The first classes are added with one call: each call costs the browser a new class attribute, and with thousands
 * of handles that was the largest part of the first render.
 *
 * @param element - the element
 * @param renderer - writes the attributes
 */
export function createAttributeWriter(element: Element, renderer: Renderer2): AttributeWriter {
  let classes: readonly string[] = [];
  let attributes: AttributeValues = {};
  return (nextClasses, nextAttributes) => {
    const gone = classes.filter((name) => !nextClasses.includes(name));
    const added = nextClasses.filter((name) => !classes.includes(name));
    if (gone.length > 0) element.classList.remove(...gone);
    if (added.length > 0) element.classList.add(...added);
    classes = nextClasses;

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
