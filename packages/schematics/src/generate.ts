import type { Tree } from './host';
import { resolveNames, type Names } from './names';
import { readWorkspace, singleProject } from './workspace';

export interface GenerateOptions {
  readonly name: string;
  readonly path?: string;
  readonly project?: string;
  readonly prefix?: string;
}

/** Writes one new file. A file that is there already is somebody's work, so it stops. */
export function generate(tree: Tree, options: GenerateOptions, template: (names: Names) => string): Names {
  const workspace = readWorkspace(tree, 'Generators need it to find the sources of the project.');
  const names = resolveNames(singleProject(workspace, options.project), options);
  if (tree.exists(names.file)) {
    throw new Error(`${names.file} already exists. Nothing was changed; pick another name.`);
  }
  tree.create(names.file, template(names));
  return names;
}

/** How a file imports the generated one, relative to the directory it is in. */
export const importPath = (names: Names): string => `./${names.name}/${names.name}`;
