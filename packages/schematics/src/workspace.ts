import type { Tree } from './host';
import { isObject, readJsonFile, type JsonFile, type JsonObject } from './json-file';

export interface Project {
  readonly name: string;
  readonly isLibrary: boolean;
  /** The directory of the sources, without slashes at the ends. */
  readonly sourceRoot: string;
  readonly prefix: string;
  /** The entry of the project in the workspace file. */
  readonly json: JsonObject;
}

export interface Workspace {
  readonly path: string;
  readonly file: JsonFile;
  readonly projects: readonly Project[];
}

const trim = (path: string): string => path.replace(/^(\.?\/)+|\/+$/g, '');
const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

export function readWorkspace(tree: Tree, byHand: string): Workspace {
  const path = tree.exists('.angular.json') ? '.angular.json' : 'angular.json';
  const file = readJsonFile(tree, path, byHand);
  const entries = isObject(file.value['projects']) ? Object.entries(file.value['projects']) : [];
  const projects = entries.flatMap(([name, json]) => {
    if (!isObject(json)) return [];
    const root = trim(text(json['root']) ?? '');
    return [
      {
        name,
        json,
        isLibrary: json['projectType'] === 'library',
        sourceRoot: trim(text(json['sourceRoot']) ?? [root, 'src'].filter(Boolean).join('/')),
        prefix: text(json['prefix']) ?? 'app',
      },
    ];
  });
  return { path, file, projects };
}

export function findProject(workspace: Workspace, name: string): Project {
  const project = workspace.projects.find((candidate) => candidate.name === name);
  if (project) return project;
  const names = workspace.projects.map((candidate) => candidate.name).join(', ');
  throw new Error(`There is no project "${name}" in ${workspace.path}. The projects are: ${names}.`);
}

/** The project that was asked for, or the only one that can be meant. */
export function singleProject(workspace: Workspace, name: string | undefined): Project {
  if (name !== undefined) return findProject(workspace, name);
  const applications = workspace.projects.filter((project) => !project.isLibrary);
  const [only, ...others] = applications.length > 0 ? applications : workspace.projects;
  if (only && others.length === 0) return only;
  throw new Error(`Say which project is meant with --project: ${workspace.projects.map((p) => p.name).join(', ')}.`);
}
