import { InjectionToken, reflectComponentType, type Type } from '@angular/core';

export const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export type DiagnosticCode =
  'wrong-namespace' | 'edge-selector' | 'unbound-input' | 'unknown-type';

export interface Diagnostic {
  code: DiagnosticCode;
  message: string;
}

/** Where development-mode findings go. */
export const DIAGNOSTICS = new InjectionToken<(finding: Diagnostic) => void>('wl.diagnostics', {
  providedIn: 'root',
  factory: () => (finding: Diagnostic) => {
    console.warn(`[wireloom] ${finding.code}: ${finding.message}`);
  },
});

/** True for `g`, `g[attr]`, `svg:g[attr]`, `g.class`: the host element will be an SVG `g`. */
export function isGroupSelector(selector: string): boolean {
  return /^(?::svg:|svg:)?g(?=$|[[.:\s,])/.test(selector);
}

/** Findings that only need the class: the selector of an edge, and inputs nobody will set. */
export function checkComponent(
  component: Type<unknown>,
  kind: 'node' | 'edge',
  propNames: readonly string[],
): Diagnostic[] {
  const mirror = reflectComponentType(component);
  if (!mirror) return [];
  const findings: Diagnostic[] = [];
  if (kind === 'edge' && !isGroupSelector(mirror.selector)) {
    findings.push({
      code: 'edge-selector',
      message: `${component.name} has the selector "${mirror.selector}". An edge component needs a "g[...]" selector: an unknown SVG element does not render its children.`,
    });
  }
  for (const { templateName } of mirror.inputs) {
    if (!propNames.includes(templateName)) {
      findings.push({
        code: 'unbound-input',
        message: `${component.name} declares the input "${templateName}", which is not a ${kind} prop. It is never bound.`,
      });
    }
  }
  return findings;
}

/** Elements of an edge that did not get the SVG namespace, usually for a missing `svg:` prefix. */
export function findForeignNamespace(root: Element): Element[] {
  return Array.from(root.children).flatMap((child) => {
    if (child.namespaceURI !== SVG_NAMESPACE) return [child];
    return child.localName === 'foreignObject' ? [] : findForeignNamespace(child);
  });
}
