import { addDependencies } from '../dependencies';
import { generate, importPath, type GenerateOptions } from '../generate';
import { installPackages, type Context, type Rule, type Tree } from '../host';
import type { Names } from '../names';
import { byHand, HEADLESS_STYLES, KIT_STYLES, registerStylesheets } from '../stylesheets';
import { readWorkspace, singleProject } from '../workspace';
import { render } from '../template';

export type Mode = 'data-driven' | 'declarative';

export interface FlowOptions extends GenerateOptions {
  readonly mode?: Mode;
  readonly skipInstall?: boolean;
}

export const flowTemplate =
  (mode: Mode | undefined): ((names: Names) => string) =>
  (names) =>
    render(`flow/files/${mode ?? 'data-driven'}.ts.template`, names);

export const stylesheetsOf = (mode: Mode | undefined) =>
  mode === 'declarative' ? [HEADLESS_STYLES, KIT_STYLES] : [KIT_STYLES];

export const packagesOf = (mode: Mode | undefined): string[] =>
  mode === 'declarative' ? ['@wireloom/core', '@wireloom/primitives'] : ['@wireloom/core'];

export function howToShow(context: Context, names: Names): void {
  context.logger.info(
    `Show it: import { ${names.className} } from '${importPath(names)}', add it to the imports of a ` +
      `component, and write <${names.elementSelector} /> in its template.`,
  );
}

export function flow(options: FlowOptions): Rule {
  return (tree: Tree, context: Context) => {
    const names = generate(tree, options, flowTemplate(options.mode));
    const workspace = readWorkspace(tree, byHand(stylesheetsOf(options.mode)));
    const project = singleProject(workspace, options.project);
    if (!project.isLibrary) {
      const changed = registerStylesheets(tree, workspace, [project], stylesheetsOf(options.mode));
      if (changed.length > 0) {
        workspace.file.save();
        context.logger.info(`Registered the styles of the flow in ${workspace.path}, project ${project.name}.`);
      }
    }
    const added = addDependencies(tree, packagesOf(options.mode));
    if (added.length > 0) {
      context.logger.info(`Added ${added.join(' and ')} to package.json.`);
      if (!options.skipInstall) installPackages(context);
    }
    howToShow(context, names);
    return tree;
  };
}
