import { inject } from '@angular/core';
import { edgePaths, type EdgePathFn } from '@wireloom/kernel';
import { EDGE_PATHS } from '../tokens';
import type { EdgePathMap } from '../types';
import { injectExtensions } from '../utils/extensions';

/** One map for all edges that see the same registrations. */
const combined = new WeakMap<object, EdgePathMap>();

/**
 * The path functions by edge type: the built-in ones, then the ones of `withEdgePaths()` from the
 * outermost injector to the nearest. The registrations of the library are in the injector of the
 * flow, which an element cannot reach, so the map starts with the same functions.
 */
export function injectEdgePaths(): EdgePathMap {
  const registrations = inject(EDGE_PATHS, { optional: true });
  if (!registrations) return edgePaths;
  let paths = combined.get(registrations);
  if (!paths) {
    paths = Object.assign({}, edgePaths, ...injectExtensions(EDGE_PATHS)) as EdgePathMap;
    combined.set(registrations, paths);
  }
  return paths;
}

/**
 * The path function of a type. A type without one, such as the name of a component, has the path of
 * the type `default`.
 *
 * @param paths - the registered functions
 * @param type - the type of an edge
 */
export function edgePathOf(paths: EdgePathMap, type: string | undefined): EdgePathFn {
  const own = type && Object.hasOwn(paths, type) ? paths[type] : undefined;
  return own ?? paths['default'] ?? edgePaths.default;
}
