import type { Project } from './workspace';

export interface Names {
  /** `color-picker` */
  readonly name: string;
  /** `ColorPicker` */
  readonly className: string;
  /** The selector of a component: `app-color-picker`. */
  readonly elementSelector: string;
  /** The attribute selector of an SVG component: `appColorPicker`. */
  readonly attributeSelector: string;
  /** Where the file goes. */
  readonly file: string;
}

export interface NameOptions {
  readonly name: string;
  readonly path?: string | undefined;
  readonly prefix?: string | undefined;
}

/** What the generated files import or use by name. A class of the same name would hide it. */
const TAKEN = new Set(
  (
    'Array Background BaseEdge Component Connection Controls Edge EdgeLabel FlowGesture GestureClaim Handle ' +
    'MiniMap Node Object PointerSample String WlConnectionLine WlEdge WlEdgeLayer WlFlow WlHandle WlNoDrag ' +
    'WlNoPan WlNode WlPane WlViewport Wireloom XYPosition'
  ).split(' '),
);

const dasherize = (value: string): string =>
  value
    .replace(/([a-z\d])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase();

const pascal = (dashed: string): string =>
  dashed
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');

/** Names and file of what `ng generate` was asked for, by the rules of `ng generate component`. */
export function resolveNames(project: Project, options: NameOptions): Names {
  const segments = options.name.split('/').filter(Boolean);
  const name = dasherize(segments.pop() ?? '');
  if (!/^[a-z][a-z\d]*(-[a-z\d]+)*$/.test(name)) {
    throw new Error(`"${options.name}" is not a name: use letters, digits and dashes, starting with a letter.`);
  }
  const className = pascal(name);
  if (TAKEN.has(className)) {
    throw new Error(`"${options.name}" would make a class ${className}, a name the generated code uses. Pick another.`);
  }
  const base = options.path ?? `${project.sourceRoot}/${project.isLibrary ? 'lib' : 'app'}`;
  const directory = [...base.split('/'), ...segments, name].filter((part) => part !== '' && part !== '.');
  if (directory.includes('..')) throw new Error(`"${options.name}" leads out of the workspace.`);
  const prefix = dasherize(options.prefix ?? project.prefix);
  const prefixed = prefix ? `${prefix}-${name}` : name;
  const [first = '', ...rest] = prefixed.split('-');
  return {
    name,
    className,
    elementSelector: prefixed,
    attributeSelector: first + rest.map(pascal).join(''),
    file: `${directory.join('/')}/${name}.ts`,
  };
}
