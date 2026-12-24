import type { Provider } from '@angular/core';
import { DirectiveSources } from '../contracts';
import { DefaultDirectiveSources } from './default-directive-sources';

/** Nodes and edges written in a template, for the scope of a flow. */
export function provideDeclarative(): Provider[] {
  return [{ provide: DirectiveSources, useClass: DefaultDirectiveSources }];
}
