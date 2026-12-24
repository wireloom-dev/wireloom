import type { Tree } from './host';
import { isObject, type JsonObject } from './json-file';
import type { Project, Workspace } from './workspace';

export interface Stylesheet {
  /** What is written into the `styles` list of the build. */
  readonly input: string;
  /** Matches an entry or an `@import` that already brings these rules. */
  readonly covers: RegExp;
}

export const KIT_STYLES: Stylesheet = {
  input: '@wireloom/core/styles/style.css',
  covers: /@wireloom\/core\/styles\/(style|base|xy-theme)(\.css)?/,
};

/** The layout rules of the headless directives. They have to come before the stylesheet of the kit. */
export const HEADLESS_STYLES: Stylesheet = {
  input: '@wireloom/primitives/styles/primitives.css',
  covers: /@wireloom\/primitives\/styles\/primitives(\.css)?/,
};

export const byHand = (sheets: readonly Stylesheet[]): string =>
  `Import the styles by hand, in the global stylesheet of the application, and run this again: ${sheets
    .map((sheet) => `@import '${sheet.input}';`)
    .join(' ')}`;

/** The name of the file an entry of a `styles` list stands for; `null` for an entry nobody loads. */
function inputOf(entry: unknown): string | null | undefined {
  if (typeof entry === 'string') return entry;
  if (!isObject(entry) || typeof entry['input'] !== 'string') return undefined;
  return entry['inject'] === false ? null : entry['input'];
}

/** The `styles` lists of a build: that of its options, and each one a configuration replaces it with. */
function styleOwners(project: Project, sheets: readonly Stylesheet[]): JsonObject[] {
  const targets = project.json['architect'] ?? project.json['targets'];
  const build = isObject(targets) ? targets['build'] : undefined;
  if (!isObject(build)) throw new Error(`Project "${project.name}" has no build target. ${byHand(sheets)}`);
  const options = (build['options'] ??= {});
  const configurations = isObject(build['configurations']) ? Object.values(build['configurations']) : [];
  if (!isObject(options)) {
    throw new Error(`The build options of project "${project.name}" are not an object. ${byHand(sheets)}`);
  }
  return [options, ...configurations.filter(isObject).filter((entry) => entry['styles'] !== undefined)];
}

/**
 * Puts the stylesheets into the build of every project, unless the list or a stylesheet in it brings
 * them already.
 *
 * @returns the names of the projects whose lists changed
 */
export function registerStylesheets(
  tree: Tree,
  workspace: Workspace,
  projects: readonly Project[],
  sheets: readonly Stylesheet[],
): string[] {
  const changed: string[] = [];
  for (const project of projects) {
    for (const owner of styleOwners(project, sheets)) {
      const list = owner['styles'] ?? [];
      const inputs = Array.isArray(list) ? list.map(inputOf) : [undefined];
      if (!Array.isArray(list) || inputs.includes(undefined)) {
        throw new Error(
          `The styles of project "${project.name}" are not a list of files, so ${workspace.path} was not ` +
            `changed. ${byHand(sheets)}`,
        );
      }
      const loaded = inputs.flatMap((input) =>
        typeof input === 'string' ? [input, tree.read(input)?.toString() ?? ''] : [],
      );
      const missing = sheets.filter((sheet) => !loaded.some((text) => sheet.covers.test(text)));
      if (missing.length === 0) continue;
      // The headless rules go in front; the kit goes behind them, and in front of the application.
      const headless = inputs.findIndex((input) => HEADLESS_STYLES.covers.test(input ?? ''));
      list.splice(missing.includes(HEADLESS_STYLES) ? 0 : headless + 1, 0, ...missing.map((sheet) => sheet.input));
      owner['styles'] = list;
      if (!changed.includes(project.name)) changed.push(project.name);
    }
  }
  return changed;
}
