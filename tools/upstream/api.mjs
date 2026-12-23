// The public surface of the upstream packages, read with the TypeScript compiler API. The compiler
// gets the sources as strings from a virtual file system and only type checks them.
//
// What is recorded is what upstream itself declares: attributes a component takes over from the
// framework (`HTMLAttributes` and the like) are not part of the surface.
import { dirname, posix } from 'node:path';
import ts from 'typescript';

export const PACKAGES = {
  '@xyflow/system': { entry: 'packages/system/src/index.ts' },
  '@xyflow/react': { entry: 'packages/react/src/index.ts', flow: 'ReactFlow', instance: 'ReactFlowInstance' },
  '@xyflow/svelte': { entry: 'packages/svelte/src/lib/index.ts', flow: 'SvelteFlow', instance: 'useSvelteFlow' },
  '@xyflow/vue': { entry: 'packages/vue/src/index.ts', flow: 'VueFlow', instance: 'VueFlowInstance' },
};

/** The files `extractApi` needs, of a list of upstream paths. */
export const isApiSource = (path) =>
  /^packages\/(system|react|svelte|vue)\/src\/.*\.(tsx?|svelte|vue)$/.test(path) && !/\.(test|spec)\.ts$/.test(path);

// Framework modules are not in the checkout. Every name upstream imports from one becomes an empty
// generic interface and an `any` value; these few have to pass the props of a component through.
const FRAMEWORK = {
  react: {
    memo: 'export declare function memo<T>(component: T, compare?: any): T;',
    forwardRef: 'export declare function forwardRef<T, P>(render: (props: P, ref: any) => any): (props: P) => any;',
    FC: 'export type FC<P = {}> = (props: P) => any;',
    ComponentType: 'export type ComponentType<P = {}> = (props: P) => any;',
    PropsWithoutRef: 'export type PropsWithoutRef<P> = P;',
    PropsWithChildren: 'export type PropsWithChildren<P = {}> = P & { children?: any };',
  },
  vue: {
    defineComponent:
      'export declare function defineComponent<P = {}, A = any, B = any, C = any>(...options: any[]): (props: P) => any;',
  },
};

const SCRIPT = /<script((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>([\s\S]*?)<\/script>/g;

/** The names of an array or object literal, for props that are declared without a type. */
function literalNames(node) {
  if (node && ts.isArrayLiteralExpression(node)) return node.elements.map((element) => element.text);
  if (node && ts.isObjectLiteralExpression(node)) return node.properties.map((property) => property.name?.text);
  if (node && ts.isObjectBindingPattern(node)) {
    return node.elements.filter((e) => !e.dotDotDotToken).map((e) => (e.propertyName ?? e.name).text);
  }
  return [];
}
const typeOfNames = (names) => `{ ${names.map((name) => `${JSON.stringify(name)}?: any;`).join(' ')} }`;

/**
 * A Svelte or Vue component file as a TypeScript module whose default export is a function
 * `(props, events) => any`.
 */
export function componentModule(path, code) {
  let generics = '';
  const scripts = [];
  for (const [, attributes, body] of code.matchAll(SCRIPT)) {
    generics ||= /\bgenerics?="([^"]*)"/.exec(attributes)?.[1] ?? '';
    scripts.push(body.replace(/^export default\b/m, 'const __options ='));
  }
  const text = scripts.join('\n;\n');
  const source = ts.createSourceFile(`${path}.ts`, text, ts.ScriptTarget.Latest, true);
  const props = [];
  let events = '{}';
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const type = node.typeArguments?.[0]?.getText(source);
      const [argument] = node.arguments;
      switch (node.expression.text) {
        case '$props': {
          const { type: annotation, name } = node.parent;
          props.push(type ?? annotation?.getText(source) ?? typeOfNames(literalNames(name)));
          break;
        }
        case 'defineProps':
          props.push(type ?? typeOfNames(literalNames(argument)));
          break;
        case 'defineModel':
          props.push(typeOfNames([argument && ts.isStringLiteral(argument) ? argument.text : 'modelValue']));
          break;
        case 'defineEmits':
          events = type ?? typeOfNames(literalNames(argument));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const all = props.map((type) => `(${type})`).join(' & ') || '{}';
  return `${text}
;declare const __component: ${generics && `<${generics}>`}(props: ${all}, events: ${events}) => any;
export default __component;
`;
}

/** Declarations for everything the sources import from modules that are not part of upstream. */
function frameworkStubs(sources, isExternal) {
  const names = new Map();
  for (const [path, code] of sources) {
    const source = ts.createSourceFile(path, code, ts.ScriptTarget.Latest);
    for (const statement of source.statements) {
      const specifier = statement.moduleSpecifier?.text;
      if (!specifier || !isExternal(specifier)) continue;
      if (!names.has(specifier)) names.set(specifier, new Set());
      const add = (list) => list?.elements?.forEach((e) => names.get(specifier).add((e.propertyName ?? e.name).text));
      if (ts.isImportDeclaration(statement)) add(statement.importClause?.namedBindings);
      else add(statement.exportClause);
    }
  }
  return new Map(
    [...names].map(([specifier, imported]) => {
      const lines = [...imported]
        .filter((name) => name !== 'default')
        .map(
          (name) =>
            FRAMEWORK[specifier]?.[name] ??
            `export interface ${name}<A = any, B = any, C = any, D = any, E = any> {}\nexport declare const ${name}: any;`,
        );
      return [specifier, `${lines.join('\n')}\ndeclare const __default: any;\nexport default __default;\n`];
    }),
  );
}

/**
 * Reads the surface from `path -> source text`. Returns `{ api, problems }`; a problem is something
 * that is exported but could not be resolved, so the surface would be silently incomplete.
 */
export function extractApi(files) {
  const sources = new Map();
  for (const [path, contents] of files) {
    const code = contents.toString();
    if (/\.(svelte|vue)$/.test(path)) sources.set(`${path}.component.ts`, componentModule(path, code));
    else sources.set(path, code);
  }

  const internal = (specifier, from) => {
    if (specifier.startsWith('.')) return posix.join(posix.dirname(from), specifier);
    if (specifier === '@xyflow/system') return 'packages/system/src/index';
    if (/^[#$]lib\//.test(specifier)) return `packages/svelte/src/lib/${specifier.slice(5)}`;
    return null;
  };
  const stubs = frameworkStubs(sources, (specifier) => internal(specifier, '') === null);
  const stubPath = (specifier) => `external/${specifier}.d.ts`;
  for (const [specifier, text] of stubs) sources.set(stubPath(specifier), text);

  const locate = (path) => {
    const bare = path.replace(/\.js$/, '');
    return [path, `${path}.component.ts`, `${bare}.ts`, `${bare}.tsx`, `${path}/index.ts`, `${path}/index.tsx`]
      .concat(`${bare}.d.ts`)
      .find((candidate) => sources.has(candidate));
  };

  const options = {
    noEmit: true,
    strict: true,
    skipLibCheck: true,
    types: [],
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.Preserve,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  };
  const libraries = dirname(ts.getDefaultLibFilePath(options)).replaceAll('\\', '/');
  const text = (name) => {
    const path = name.replaceAll('\\', '/');
    if (path.startsWith(`${libraries}/`)) return ts.sys.readFile(path);
    return sources.get(path.replace(/^\/upstream\//, ''));
  };
  const host = {
    fileExists: (name) => text(name) !== undefined,
    readFile: text,
    getSourceFile: (name, target) => {
      const code = text(name);
      return code === undefined ? undefined : ts.createSourceFile(name, code, target, true);
    },
    getDefaultLibFileName: () => `${libraries}/lib.d.ts`,
    getDefaultLibLocation: () => libraries,
    writeFile: () => {},
    getCurrentDirectory: () => '/upstream',
    getCanonicalFileName: (name) => name,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    resolveModuleNameLiterals: (literals, containing) =>
      literals.map(({ text: specifier }) => {
        const path = internal(specifier, containing.replace(/^\/upstream\//, ''));
        const found = path === null ? stubPath(specifier) : locate(path);
        if (!found || !sources.has(found)) return { resolvedModule: undefined };
        const extension = found.endsWith('.d.ts') ? '.d.ts' : posix.extname(found);
        return { resolvedModule: { resolvedFileName: `/upstream/${found}`, extension } };
      }),
  };

  const entries = Object.values(PACKAGES).map(({ entry }) => `/upstream/${entry}`);
  const program = ts.createProgram(
    entries.filter((entry) => host.fileExists(entry)),
    options,
    host,
  );
  const checker = program.getTypeChecker();
  const problems = [];
  const api = {};
  for (const [name, { entry, flow, instance }] of Object.entries(PACKAGES)) {
    const source = program.getSourceFile(`/upstream/${entry}`);
    if (source) api[name] = readPackage(checker, source, { name, flow, instance }, problems);
    else problems.push(`${name}: there is no ${entry}`);
  }
  return { api, problems };
}

const sorted = (object) => Object.fromEntries(Object.entries(object).sort(([a], [b]) => (a < b ? -1 : 1)));

function readPackage(checker, source, { name: packageName, flow, instance }, problems) {
  const { SymbolFlags, TypeFlags } = ts;
  const isAny = (type) => (type.flags & TypeFlags.Any) !== 0;
  const namesOf = (type) => {
    const names = checker.getPropertiesOfType(type).map((property) => property.name);
    return [...new Set(names)].sort();
  };
  const exports = {};
  const components = {};
  let members = null;

  for (const exported of checker.getExportsOfModule(checker.getSymbolAtLocation(source))) {
    const { name } = exported;
    const symbol = exported.flags & SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    // `export default <expression>` is a property of its module.
    const callable = symbol.flags & (SymbolFlags.Variable | SymbolFlags.Function | SymbolFlags.Property);
    const type = callable ? checker.getTypeOfSymbol(symbol) : null;
    const [signature] = type?.getCallSignatures() ?? [];

    if (checker.isUnknownSymbol(symbol)) problems.push(`${packageName}: cannot resolve the export ${name}`);
    else if (symbol.flags & SymbolFlags.Class) exports[name] = 'class';
    else if (symbol.flags & SymbolFlags.Enum) exports[name] = 'enum';
    else if (flow && signature && /^[A-Z]/.test(name)) exports[name] = 'component';
    else if (signature) exports[name] = 'function';
    else if (callable) exports[name] = 'const';
    else exports[name] = 'type';

    if (exports[name] === 'component') {
      const [props, events] = signature.getParameters().map((parameter) => checker.getTypeOfSymbol(parameter));
      if (props && isAny(props)) problems.push(`${packageName}: cannot resolve the props of ${name}`);
      const emitted = events && signature.getParameters()[1].name === 'events' ? namesOf(events) : [];
      components[name] = { props: props ? namesOf(props) : [], ...(emitted.length > 0 && { events: emitted }) };
    }
    if (name === instance) {
      const target = signature ? signature.getReturnType() : checker.getDeclaredTypeOfSymbol(symbol);
      if (isAny(target)) problems.push(`${packageName}: cannot resolve ${instance}`);
      members = {};
      for (const member of checker.getPropertiesOfType(target)) {
        const called = checker.getTypeOfSymbol(member).getCallSignatures().length > 0;
        members[member.name] = called ? 'method' : 'property';
      }
    }
  }

  if (!flow) return { exports: sorted(exports) };
  if (!components[flow]?.props.length) problems.push(`${packageName}: there is no component ${flow} with props`);
  if (!members) problems.push(`${packageName}: there is no ${instance}`);
  const { [flow]: flowComponent, ...others } = components;
  return {
    exports: sorted(exports),
    flow: { component: flow, ...flowComponent },
    components: sorted(others),
    instance: sorted(members ?? {}),
  };
}
