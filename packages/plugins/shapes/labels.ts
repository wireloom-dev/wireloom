import { InjectionToken, type Provider } from '@angular/core';

/** The texts this plugin gives assistive technology. */
export interface ShapeLabels {
  /** The name of the text field while a text is edited. */
  readonly textField: string;
}

export const SHAPE_LABELS = new InjectionToken<ShapeLabels>('wireloom shape labels', {
  factory: () => ({ textField: 'Text of the node' }),
});

/**
 * Replaces the texts of the shape nodes, for another language.
 *
 * @param labels - the texts
 *
 * @example
 * ```ts
 * providers: [provideShapeLabels({ textField: 'Text des Knotens' })]
 * ```
 */
export function provideShapeLabels(labels: ShapeLabels): Provider {
  return { provide: SHAPE_LABELS, useValue: labels };
}
