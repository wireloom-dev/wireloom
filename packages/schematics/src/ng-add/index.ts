import { addDependencies } from '../dependencies';
import { flowTemplate, howToShow, packagesOf, stylesheetsOf, type Mode } from '../flow';
import { installPackages, type Context, type Rule, type Tree } from '../host';
import { resolveNames } from '../names';
import { byHand, registerStylesheets } from '../stylesheets';
import { findProject, readWorkspace, singleProject } from '../workspace';

export interface NgAddOptions {
  readonly project?: string;
  readonly starter?: 'none' | Mode;
  readonly name?: string;
  readonly path?: string;
  readonly skipInstall?: boolean;
}

/** Sets the library up. Running it again changes nothing. */
export function ngAdd(options: NgAddOptions): Rule {
  return (tree: Tree, context: Context) => {
    const mode = options.starter === 'none' ? undefined : options.starter;
    const workspace = readWorkspace(tree, byHand(stylesheetsOf(mode)));
    const projects =
      options.project === undefined
        ? workspace.projects.filter((project) => !project.isLibrary)
        : [findProject(workspace, options.project)];
    if (projects.length === 0) {
      throw new Error(`${workspace.path} has no application. Say which project to set up with --project.`);
    }

    // Nothing is written before every question is answered: a failed schematic leaves no trace.
    const names =
      mode &&
      resolveNames(singleProject(workspace, options.project), {
        name: options.name ?? 'flow',
        path: options.path,
      });
    const changes: string[] = [];

    const added = addDependencies(tree, packagesOf(mode));
    if (added.length > 0) changes.push(`added ${added.join(' and ')} to package.json`);

    const styled = registerStylesheets(tree, workspace, projects, stylesheetsOf(mode));
    if (styled.length > 0) {
      workspace.file.save();
      const sheets = stylesheetsOf(mode).map((sheet) => sheet.input);
      changes.push(`registered ${sheets.join(' and ')} in ${workspace.path} for ${styled.join(', ')}`);
    }

    if (names) {
      if (tree.exists(names.file)) {
        context.logger.info(`Kept ${names.file}, which exists already.`);
      } else {
        tree.create(names.file, flowTemplate(mode)(names));
        changes.push(`created ${names.file}`);
      }
      howToShow(context, names);
    }

    if (added.length > 0 && !options.skipInstall) installPackages(context);
    context.logger.info(
      changes.length > 0 ? `Wireloom: ${changes.join('; ')}.` : 'Wireloom is set up already; nothing was changed.',
    );
    return tree;
  };
}
