/**
 * What the CLI hands to a schematic, as far as these schematics use it. They import nothing from
 * `@angular-devkit`: a factory returns a function of the tree, and that is the whole public shape.
 */
export interface Tree {
  /** The content of a file, relative to the workspace root; `null` without one. */
  read(path: string): { toString(): string } | null;
  exists(path: string): boolean;
  create(path: string, content: string): void;
  overwrite(path: string, content: string): void;
}

export interface Context {
  readonly logger: {
    info(message: string): void;
    warn(message: string): void;
  };
  /** Work the CLI does once the files are written. */
  addTask(task: { toConfiguration(): { name: string; options: Record<string, unknown> } }): unknown;
}

export type Rule = (tree: Tree, context: Context) => Tree;

/** Asks the CLI to run the package manager, the task `NodePackageInstallTask` of the devkit stands for. */
export function installPackages(context: Context): void {
  context.addTask({ toConfiguration: () => ({ name: 'node-package', options: { command: 'install', quiet: true } }) });
}
