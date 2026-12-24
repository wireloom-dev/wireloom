import { reflectComponentType, type Type } from '@angular/core';

/** A problem of a custom edge, for `FlowDiagnostics.report`. */
export type EdgeProblem = readonly [code: string, message: string];

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
/** `g`, `g[attr]`, `svg:g.class`: the element of the component is an SVG group. */
const GROUP = /^(?::svg:|svg:)?g(?=$|[[.:\s,])/;

/**
 * What the class of an edge component tells: a selector that makes an element SVG does not draw, and
 * inputs nobody sets.
 *
 * @param component - the component
 * @param props - the names an edge has
 */
export function checkEdgeComponent(component: Type<unknown>, props: ReadonlySet<string>): EdgeProblem[] {
  const mirror = reflectComponentType(component);
  if (!mirror) return [];
  const problems: EdgeProblem[] = [];
  if (!GROUP.test(mirror.selector)) {
    problems.push([
      'edge-selector',
      `The edge component ${component.name} has the selector "${mirror.selector}". It needs one for a "g" element, such as "g[appEdge]", or the browser does not draw it.`,
    ]);
  }
  for (const { templateName } of mirror.inputs) {
    if (!props.has(templateName)) {
      problems.push([
        'unbound-input',
        `The edge component ${component.name} has the input "${templateName}", which is not a property of an edge. It is never set.`,
      ]);
    }
  }
  return problems;
}

/** Whether an element is the host of a component that shows nothing here, as `<wl-edge-label>` does. */
const isPlaceholder = (element: Element): boolean =>
  element.localName.includes('-') &&
  element.childElementCount === [...element.children].filter(isPlaceholder).length &&
  [...element.childNodes].every((node) => node.nodeType !== node.TEXT_NODE || !node.nodeValue?.trim());

/**
 * The elements of an edge that the browser does not draw, because they are HTML and not SVG. The
 * content of a `foreignObject` is HTML on purpose.
 *
 * @param root - the element of the edge
 */
export function findHtmlElements(root: Element): Element[] {
  return [...root.children].flatMap((child) => {
    if (child.namespaceURI !== SVG_NAMESPACE) return isPlaceholder(child) ? [] : [child];
    return child.localName === 'foreignObject' ? [] : findHtmlElements(child);
  });
}

/**
 * Says what is wrong with an element inside an edge.
 *
 * @param element - the element
 * @param type - the type of the edge
 */
export const htmlElementProblem = ({ localName }: Element, type: string): EdgeProblem => [
  'wrong-namespace',
  `The edge type "${type}" has a <${localName}> that is HTML and not SVG, so it is not drawn. Write <svg:${localName}>, or put HTML into <wl-edge-label-renderer> or a foreignObject.`,
];
