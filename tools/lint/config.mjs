// The ESLint configuration of the workspace: docs/standards/quality.md as rules. eslint.config.mjs
// at the root re-exports it; tools/lint/rules.test.mjs proves each project rule with a fixture.
import eslint from '@eslint/js';
import angular from 'angular-eslint';
import globals from 'globals';
import { fileURLToPath } from 'node:url';
import tseslint from 'typescript-eslint';
import fencedBrowserGlobals from './fenced-browser-globals.mjs';
import layers from './layers.mjs';
import noDomBehaviour from './no-dom-behaviour.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

const plugin = {
  rules: {
    layers,
    'no-dom-behaviour': noDomBehaviour,
    'fenced-browser-globals': fencedBrowserGlobals,
  },
};

const LIBRARY = [
  'packages/{primitives,core,plugins,layout,routing,renderers,compute,collab,devtools,elements}/**/*.ts',
];
const TESTS = ['**/*.spec.ts', '**/*.test-d.ts', '**/testing/**', '**/testing-internal/**'];

const SIGNAL_MEMBERS = 'input|output|model|inject|viewChild|viewChildren|contentChild|contentChildren';

/** WebMCP is a draft and Angular's functions for it are experimental, so one file names them (ADR-0017). */
const WEB_MCP = '/^(modelContext|toolManager|WebMCP|.*ExperimentalWebMcp.*|experimentalWebMcp.*)$/';
const webMcp = {
  selector: `:matches(Identifier[name=${WEB_MCP}], Literal[value=${WEB_MCP}])`,
  message: 'Only packages/primitives/webmcp/web-mcp-binding.ts names the browser API or the Angular API of WebMCP.',
};

/** Restrictions that hold for every TypeScript file, tests included. */
const everywhere = [
  webMcp,
  {
    selector:
      'Decorator > CallExpression[callee.name=/^(Input|Output|ViewChild|ViewChildren|ContentChild|ContentChildren|HostBinding|HostListener|NgModule)$/]',
    message: 'Signals and `host` metadata only; no decorator inputs, outputs, queries, host members or NgModules.',
  },
  {
    selector: 'MemberExpression[object.name="ChangeDetectionStrategy"]',
    message: 'Change detection is never stated: OnPush is the default.',
  },
];

/** Restrictions for library code outside tests. */
const library = [
  ...everywhere,
  {
    // `SpatialService` is the name of a contract, not an Angular building block (glossary).
    selector: 'ClassDeclaration[id.name=/^(?!(Default)?SpatialService$).+(Component|Directive|Service)$/]',
    message: 'No Component, Directive or Service suffix.',
  },
  {
    selector: `PropertyDefinition[readonly!=true] > CallExpression.value[callee.name=/^(${SIGNAL_MEMBERS})$/]`,
    message: 'Inputs, outputs, models, queries and injected dependencies are `readonly`.',
  },
  {
    selector: `PropertyDefinition[readonly!=true] > CallExpression.value[callee.object.name=/^(${SIGNAL_MEMBERS})$/]`,
    message: 'Inputs, outputs, models, queries and injected dependencies are `readonly`.',
  },
  {
    selector: 'Decorator[expression.callee.name="Component"] Property[key.name=/^(styles|styleUrl|styleUrls)$/]',
    message: 'Library components have no styles; CSS lives in the styles directory of the package.',
  },
  {
    selector:
      'Decorator[expression.callee.name="Component"] > CallExpression > ObjectExpression:not(:has(> Property[key.name="encapsulation"][value.property.name="None"]))',
    message:
      'Library components use `encapsulation: ViewEncapsulation.None`, so the stylesheet of the package applies.',
  },
  {
    selector:
      'CallExpression[callee.property.name=/^(appendChild|insertBefore|replaceChild|removeChild|insertAdjacentHTML|insertAdjacentElement|createElement|createElementNS|createText)$/]',
    message: 'No DOM surgery: it breaks hydration. Structure comes from templates.',
  },
  {
    selector: 'MemberExpression[property.name=/^(innerHTML|outerHTML|detectChanges|markForCheck)$/]',
    message: 'No raw HTML and no manual change detection; write a signal.',
  },
  { selector: 'Identifier[name=/^bypassSecurityTrust/]', message: 'Never bypass sanitisation.' },
];

const zone = { group: ['zone.js', 'zone.js/*'], message: 'This library is zoneless.' };
const angularBans = {
  name: '@angular/core',
  importNames: ['NgZone', 'ChangeDetectorRef', 'ApplicationRef'],
  message: 'Zoneless and signals only: state changes are signal writes.',
};
const commonBans = {
  name: '@angular/common',
  importNames: ['NgClass', 'NgStyle', 'NgIf', 'NgFor', 'NgForOf', 'NgSwitch', 'CommonModule'],
  message: 'Use class and style bindings and built-in control flow.',
};

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '.angular/**',
      '.worktrees/**',
      '.claude/**',
      'api/**',
      'coverage/**',
      'test-results/**',
      'spikes/**',
      'upstream/**',
      'tools/plan/**',
      '**/*.tsx',
      '**/*.generated.ts',
    ],
  },
  {
    files: ['**/*.{js,mjs}'],
    extends: [eslint.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      angular.configs.tsRecommended,
    ],
    plugins: { wl: plugin },
    processor: angular.processInlineTemplates,
    languageOptions: { parserOptions: { project: './tsconfig.check.json', tsconfigRootDir: root } },
    rules: {
      'wl/layers': 'error',
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      '@angular-eslint/prefer-inject': 'error',
      '@angular-eslint/prefer-standalone': 'error',
      '@angular-eslint/prefer-signals': 'error',
      '@angular-eslint/prefer-output-emitter-ref': 'error',
      '@angular-eslint/component-selector': [
        'error',
        [
          { type: 'element', prefix: ['wl', 'wire', 'app'], style: 'kebab-case' },
          { type: 'attribute', prefix: ['wl', 'app'], style: 'camelCase' },
        ],
      ],
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: ['wl', 'app'], style: 'camelCase' }],
      'no-restricted-imports': ['error', { patterns: [zone] }],
      'no-restricted-syntax': ['error', ...everywhere],
    },
  },
  {
    files: LIBRARY,
    ignores: TESTS,
    rules: {
      'wl/no-dom-behaviour': 'error',
      'wl/fenced-browser-globals': 'error',
      'no-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-imports': ['error', { patterns: [zone], paths: [angularBans, commonBans] }],
      'no-restricted-syntax': ['error', ...library],
      'no-restricted-globals': [
        'error',
        ...['setTimeout', 'setInterval', 'requestAnimationFrame'].map((name) => ({
          name,
          message: 'Time goes through the FlowClock.',
        })),
      ],
      'no-restricted-properties': ['error', { object: 'performance', property: 'now', message: 'Ask the FlowClock.' }],
    },
  },
  {
    // The two places that read the DOM: the interaction classes, a node's drag
    // handle selector and editable targets (ICR WP-016, ICR WP-107, ADR-0014).
    files: ['packages/primitives/src/lib/input/element-registry.ts', 'packages/primitives/src/lib/utils/is-typing.ts'],
    rules: { 'wl/no-dom-behaviour': 'off' },
  },
  {
    // The one place that renders: what the application has written behind a binding comes in no other way (ADR-0031).
    files: ['packages/primitives/src/lib/utils/write-back.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [zone],
          paths: [
            { ...angularBans, importNames: angularBans.importNames.filter((name) => name !== 'ApplicationRef') },
            commonBans,
          ],
        },
      ],
    },
  },
  {
    files: ['packages/primitives/webmcp/web-mcp-binding.ts'],
    rules: { 'no-restricted-syntax': ['error', ...library.filter((rule) => rule !== webMcp)] },
  },
  {
    // A stand-in for the browser, and the suite against the real one.
    files: ['packages/primitives/webmcp/**/*.spec.ts', 'e2e/agents/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', ...everywhere.filter((rule) => rule !== webMcp)] },
  },
  {
    files: ['packages/primitives/src/lib/clock/**/*.ts'],
    rules: { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' },
  },
  {
    files: ['packages/kernel/src/**/*.ts'],
    ignores: ['**/*.spec.ts', '**/*.test-d.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...[
          'window',
          'document',
          'navigator',
          'globalThis',
          'process',
          'console',
          'Date',
          'performance',
          'setTimeout',
          'setInterval',
          'queueMicrotask',
          'requestAnimationFrame',
        ].map((name) => ({ name, message: 'The kernel reads no globals; time and randomness are parameters.' })),
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Randomness is a parameter.' },
      ],
    },
  },
  {
    // The data model is declared with `type`, as upstream declares it: unlike an interface, a type is
    // assignable to `Record<string, unknown>`, so application code written for React Flow keeps compiling.
    files: ['packages/kernel/src/**/*.ts'],
    rules: { '@typescript-eslint/consistent-type-definitions': 'off' },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: { '@angular-eslint/template/prefer-control-flow': 'error' },
  },
);
