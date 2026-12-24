import { inject } from '@angular/core';
import { FlowMeasurer } from '../contracts';

/**
 * A function that measures nodes and their handles again, after a change the library cannot see:
 * a handle that CSS moved.
 *
 * @returns takes one id or several
 */
export function injectUpdateNodeInternals(): (id: string | readonly string[]) => void {
  const measurer = inject(FlowMeasurer);
  return (id) => {
    measurer.request(typeof id === 'string' ? [id] : id);
  };
}
