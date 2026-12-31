// Which file may import what (docs/architecture/overview.md#layers).
import { posix, relative } from 'node:path';
import { EXTENSIONS as extensionNames, readExtension } from '../build/extensions.mjs';

const XYFLOW = /^@xyflow\//;
const UPSTREAM = /^(@xyflow\/|d3$|d3-|d3\/)/;
const UPSTREAM_ALLOWED = /^(tools\/oracle|apps\/reference|apps\/bench)\//;
const EXTENSIONS = extensionNames.join('|');
// The test helpers of the kernel are left out of the package, so they may import what a spec may.
const SPEC = /\.(spec|test-d)\.tsx?$|^packages\/kernel\/src\/lib\/testing\//;

const PUBLIC_ENTRY = {
  kernel: /^@wireloom\/kernel$/,
  primitives: /^@wireloom\/primitives(\/(testing|agent-code|agent-tools|webmcp|webmcp\/testing))?$/,
  core: /^@wireloom\/core(\/(background|controls|minimap|node-resizer|node-toolbar|edge-toolbar|agent-settings|testing))?$/,
};

/** Primitives and kit layers, lowest first. A layer may import its own and everything before it. */
const ORDER = ['kernel', 'primitives', 'core', 'extension'];

const layerOf = (file) =>
  /^packages\/(kernel|primitives|core)\//.exec(file)?.[1] ??
  (new RegExp(`^packages/(${EXTENSIONS})/`).test(file) ? 'extension' : null);

/** The package directory and the entry point directory a file belongs to. */
const entryOf = (file) =>
  /^packages\/(?:kernel|primitives|core)\/(?:webmcp\/testing|[^/]+)/.exec(file)?.[0] ??
  new RegExp(`^packages/(?:${EXTENSIONS})/[^/]+`).exec(file)?.[0] ??
  /^(apps|e2e|tools)\/[^/]+/.exec(file)?.[0] ??
  null;

/** The feature directory below `primitives/src/lib`; `state/<name>` is one feature each. */
const featureOf = (file) => /^packages\/primitives\/src\/lib\/(state\/[^/.]+|[^/]+)/.exec(file)?.[1] ?? null;

const extensionOf = (file) => new RegExp(`^packages/(${EXTENSIONS})/`).exec(file)?.[1] ?? null;
/** `d3-force` of `d3-force/src/x`, `@scope/name` of `@scope/name/entry`. */
const packageOf = (source) => /^(@[^/]+\/[^/]+|[^/]+)/.exec(source)?.[1] ?? source;
const ANGULAR = /^@angular\//;
const BASE = /^@angular\/(common|core)$/;
/** What a spec of an extension may import besides what its package declares. */
const TEST_TOOLS = /^(vitest(\/.*)?|fast-check|node:.*|@angular\/.*)$/;

const manifests = new Map();
/** What the package of an extension declares. Read once per workspace. */
function manifestOf(root, name) {
  const key = `${root}|${name}`;
  if (!manifests.has(key)) manifests.set(key, readExtension(root, name));
  return manifests.get(key);
}

const SHARED_FEATURES = new Set(['contracts', 'tokens', 'types', 'utils']);
/** Fakes, drivers and render helpers. Specs of the primitives and of the kit use them by path; nothing ships them. */
const TESTING_INTERNAL = /^packages\/primitives\/src\/lib\/testing-internal(\/|$)/;
const WIRING_FEATURES = new Set(['flow', 'scope', 'testing-internal']);

export default {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      upstream: '"{{source}}" may be imported only by tools/oracle and the reference apps.',
      kernel: 'The kernel imports nothing but its own files: "{{source}}".',
      layer: 'Imports point down only: {{from}} must not import "{{source}}".',
      deep: 'Import the public entry point, not "{{source}}".',
      relative: 'Import another package or entry point by its name, not by the path "{{source}}".',
      feature: 'Features of the primitives meet in contracts/ and tokens/; do not import "{{source}}".',
      undeclared:
        '"{{source}}" is not a dependency or a peer of @wireloom/{{extension}}. A library is a peer of the package that needs it; ask for it in an interface change request.',
      required: '"{{source}}" has to be an optional peer of @wireloom/{{extension}}, or every application installs it.',
      needed:
        '"{{source}}" must not be an optional peer: @wireloom/{{extension}} has one entry point and does not load without it, so the package manager has to say when it is missing.',
      plugin: 'Plugins do not import each other, so that each can be used alone: "{{source}}".',
      contracts:
        'A contract imports only types/, other contracts, @angular/core and @wireloom/kernel, so that it never pulls in an implementation: "{{source}}".',
    },
  },
  create(context) {
    const file = relative(context.cwd, context.filename).replace(/\\/g, '/');
    const layer = layerOf(file);
    const spec = SPEC.test(file);
    const extension = extensionOf(file);

    /** The rules of an extension package: the public API of the library and what its own manifest declares. */
    function checkExtension(source, report, isLater) {
      const { entries, uses, optional, libraries } = manifestOf(context.cwd, extension);
      const own = `@wireloom/${extension}`;
      const name = packageOf(source);
      if (XYFLOW.test(source)) report('upstream');
      else if (name === own) {
        if (!entries.has(source)) report('deep');
        // The entry points of the other packages are parts of one extension.
        else if (extension === 'plugins') report('plugin');
      } else if (name.startsWith('@wireloom/') && !(name.slice('@wireloom/'.length) in PUBLIC_ENTRY)) {
        const other = name.slice('@wireloom/'.length);
        if (!extensionNames.includes(other)) report('layer');
        else if (!uses.has(name)) report('undeclared');
        else if (!optional.has(name)) report('required');
        else if (!manifestOf(context.cwd, other).entries.has(source)) report('deep');
      } else if (!name.startsWith('@wireloom/') && !(spec && TEST_TOOLS.test(source))) {
        if (!uses.has(name)) report('undeclared');
        // Whoever uses a package with one entry point needs its library. With several, only one of them may need it.
        else if (libraries.has(name) && [...entries].filter((entry) => !entry.endsWith('.css')).length === 1) {
          if (optional.has(name) && !isLater) report('needed');
        }
        // Most plugins need no forms, so in that package a peer such as `@angular/forms` is optional as well.
        else if (!(extension === 'plugins' ? BASE : ANGULAR).test(name) && !optional.has(name)) report('required');
      }
    }

    /** @param isLater whether the module is loaded by `import()`, when the code asks for it */
    function check(node, isLater = false) {
      const source = node?.value;
      if (typeof source !== 'string') return;
      const report = (messageId) => context.report({ node, messageId, data: { source, from: layer, extension } });

      if (featureOf(file) === 'contracts' && !spec) {
        const target = featureOf(posix.join(posix.dirname(file), source));
        const allowed = source.startsWith('.')
          ? target === 'contracts' || target === 'types'
          : source === '@angular/core' || source === '@wireloom/kernel';
        if (!allowed) {
          report('contracts');
          return;
        }
      }

      if (extension && !source.startsWith('.')) {
        checkExtension(source, report, isLater);
        if (!/^@wireloom\/(kernel|primitives|core)(\/|$)/.test(source)) return;
      }

      if (UPSTREAM.test(source)) {
        if (!UPSTREAM_ALLOWED.test(file)) report('upstream');
        return;
      }

      if (source.startsWith('.')) {
        const target = posix.join(posix.dirname(file), source);
        if (spec && /^packages\/(primitives|core)\//.test(file) && TESTING_INTERNAL.test(target)) return;
        if (entryOf(file) !== entryOf(target) && (layer || target.startsWith('packages/'))) {
          report('relative');
          return;
        }
        const from = featureOf(file);
        const to = featureOf(target);
        if (from && to && from !== to && !spec && !WIRING_FEATURES.has(from) && !SHARED_FEATURES.has(to)) {
          report('feature');
        }
        return;
      }

      const name = /^@wireloom\/([^/]+)/.exec(source)?.[1];
      if (layer === 'kernel') {
        const testOnly = spec && /^(vitest|fast-check|@wireloom\/oracle|node:.*)$/.test(source);
        if (!testOnly) report('kernel');
        return;
      }
      if (extensionNames.includes(name) && !extension) {
        if (layer) report('layer');
        else if (!manifestOf(context.cwd, name).entries.has(source)) report('deep');
        return;
      }
      if (!name || !(name in PUBLIC_ENTRY)) {
        if (name === 'oracle' && !spec && !file.startsWith('tools/oracle/')) report('layer');
        return;
      }
      if (/\/styles\//.test(source)) return;
      if (!PUBLIC_ENTRY[name].test(source)) report('deep');
      else if (layer && ORDER.indexOf(name) > ORDER.indexOf(layer)) report('layer');
    }

    return {
      ImportDeclaration: (node) => check(node.source),
      ExportNamedDeclaration: (node) => check(node.source),
      ExportAllDeclaration: (node) => check(node.source),
      ImportExpression: (node) => check(node.source, true),
      TSImportType: (node) => check(node.source ?? node.argument?.literal),
      'CallExpression[callee.name="require"]': (node) => check(node.arguments[0]),
    };
  },
};
