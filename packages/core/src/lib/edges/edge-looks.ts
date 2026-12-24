import { Injectable, inject, type TemplateRef, type Type } from '@angular/core';
import { edgePaths } from '@wireloom/kernel';
import { EDGE_PATHS, injectExtensions } from '@wireloom/primitives';
import { EdgeTypeRegistry } from '../types/type-registry';

/** What draws an edge. */
export interface EdgeLook {
  /** The type in force: `default` when nobody knows the one of the edge. */
  readonly type: string;
  /** The template or the component. Without one the path function of the type is drawn. */
  readonly view: TemplateRef<unknown> | Type<unknown> | undefined;
  /** The type of the edge, when nobody knows it. */
  readonly unknown?: string;
}

/** Finds the look of the edges of a flow: a template, then a component, then a path function. */
@Injectable()
export class EdgeLooks {
  private readonly types = inject(EdgeTypeRegistry);
  private readonly paths = [edgePaths, ...injectExtensions(EDGE_PATHS)];

  /**
   * The look of a type.
   *
   * @param name - the type of the edge
   */
  of(name: string | undefined): EdgeLook {
    const type = name === undefined || name === '' ? 'default' : name;
    const view = this.types.resolve(type);
    if (view || this.paths.some((paths) => Object.hasOwn(paths, type))) return { type, view };
    return { type: 'default', view: this.types.resolve('default'), unknown: type };
  }
}
