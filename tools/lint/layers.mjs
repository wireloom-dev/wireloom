// Which file may import what (docs/architecture/overview.md#layers).
import { posix, relative } from 'node:path';

const UPSTREAM = /^(@xyflow\/|d3$|d3-|d3\/)/;
const UPSTREAM_ALLOWED = /^(tools\/oracle|apps\/reference|apps\/bench)\//;
const EXTENSIONS = 'plugins|layout|routing|renderers|compute|collab|devtools|elements';
// The test helpers of the kernel are left out of the package, so they may import what a spec may.
const SPEC = /\.(spec|test-d)\.tsx?$|^packages\/kernel\/src\/lib\/testing\//;

const PUBLIC_ENTRY = {
  kernel: /^@wireloom\/kernel$/,
  primitives: /^@wireloom\/primitives(\/(testing|agent-tools|webmcp|webmcp\/testing))?$/,
  core: /^@wireloom\/core(\/(background|controls|minimap|node-resizer|node-toolbar|edge-toolbar|testing))?$/,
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
      contracts:
        'A contract imports only types/, other contracts, @angular/core and @wireloom/kernel, so that it never pulls in an implementation: "{{source}}".',
    },
  },
  create(context) {
    const file = relative(context.cwd, context.filename).replace(/\\/g, '/');
    const layer = layerOf(file);
    const spec = SPEC.test(file);

    function check(node) {
      const source = node?.value;
      if (typeof source !== 'string') return;
      const report = (messageId) => context.report({ node, messageId, data: { source, from: layer } });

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
      ImportExpression: (node) => check(node.source),
      TSImportType: (node) => check(node.source ?? node.argument?.literal),
      'CallExpression[callee.name="require"]': (node) => check(node.arguments[0]),
    };
  },
};
