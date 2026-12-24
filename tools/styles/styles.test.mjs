// The stylesheets of the kit and of the primitives: `node --test "tools/styles/*.test.mjs"`.
/* global getComputedStyle -- called inside the browser, in the functions Playwright evaluates */
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import stylelint from 'stylelint';
import { checkDrift, facts, FILES, FORK, pinnedUpstream } from './check-drift.mjs';
import { readStylesheet } from './css.mjs';
import { GUIDE, themingGuide } from './theming-guide.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(join(root, 'package.json'));
const kit = (name) => join(FORK, name);
const primitives = join(root, 'packages/primitives/styles/primitives.css');
const smoke = (name) => pathToFileURL(join(root, 'tools/styles/smoke', name)).href;

function withFork(change, run) {
  const directory = mkdtempSync(join(tmpdir(), 'wp002-'));
  try {
    cpSync(FORK, directory, { recursive: true });
    const file = join(directory, 'style.css');
    writeFileSync(file, change(readFileSync(file, 'utf8')));
    return run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe('drift', () => {
  it('lists nothing at the pin, against the built and the source stylesheets of upstream', () => {
    assert.deepEqual(checkDrift(), []);
    assert.deepEqual(checkDrift({ upstream: join(dirname(pinnedUpstream()), 'src/styles') }), []);
  });

  it('lists a selector removed from the fork by name', () => {
    const found = withFork(
      (css) => css.replace(/\.angular-flow__edgeupdater \{[^}]*\}/, ''),
      (fork) => checkDrift({ fork }),
    );
    assert.ok(found.some((d) => d.kind === 'missing' && d.fact.endsWith('.angular-flow__edgeupdater')));
  });

  it('lists a custom property removed from the fork, and a changed default, by name', () => {
    const removed = withFork(
      (css) => css.replaceAll('--xy-resize-background-color-default', '--gone'),
      (fork) => checkDrift({ fork }),
    );
    assert.ok(removed.some((d) => d.fact === 'custom property --xy-resize-background-color-default'));

    const changed = withFork(
      (css) => css.replace('--xy-node-border-radius-default: 3px', '--xy-node-border-radius-default: 4px'),
      (fork) => checkDrift({ fork }),
    );
    assert.ok(changed.some((d) => d.kind === 'missing' && d.fact.includes('--xy-node-border-radius-default: 3px')));
  });
});

describe('the stylesheet files', () => {
  it('put every rule of the kit and of the primitives in the cascade layer xyflow', () => {
    for (const file of [...FILES.map(kit), primitives]) {
      const unlayered = readStylesheet(file).rules.filter((rule) => !rule.context.startsWith('@layer xyflow'));
      assert.deepEqual(unlayered, [], file);
    }
    for (const name of FILES) assert.ok(facts(kit(name)).has('layer xyflow'));
  });

  it('carry the upstream licence notice', () => {
    for (const name of FILES) {
      const css = readFileSync(kit(name), 'utf8');
      assert.match(css, /^\/\*!/);
      assert.match(css, /Copyright \(c\) 2019-2025 webkid GmbH/);
      assert.match(css, /Permission is hereby granted/);
    }
    assert.match(readFileSync(primitives, 'utf8'), /webkid GmbH/);
  });

  it('are exported by the packages under their public names', () => {
    for (const id of [
      '@wireloom/core/styles/style.css',
      '@wireloom/core/styles/base.css',
      '@wireloom/core/styles/xy-theme.css',
      '@wireloom/primitives/styles/primitives.css',
    ]) {
      assert.ok(readFileSync(require.resolve(id), 'utf8').includes('@layer xyflow'), id);
    }
  });

  it('are the only styles: no library component has any, and each turns encapsulation off', () => {
    const offenders = [];
    for (const entry of readdirSync(join(root, 'packages'), { recursive: true, withFileTypes: true })) {
      const path = join(entry.parentPath, entry.name);
      if (!entry.isFile() || !/\.ts$/.test(path) || /node_modules|\.spec\.|testing/.test(path)) continue;
      for (const [decorator] of readFileSync(path, 'utf8').matchAll(/@Component\(\{[\s\S]*?\n\}\)/g)) {
        if (/\bstyle(s|Url|Urls)\s*:/.test(decorator)) offenders.push(`${path}: styles`);
        if (!decorator.includes('ViewEncapsulation.None')) offenders.push(`${path}: encapsulation`);
      }
    }
    assert.deepEqual(offenders, []);
  });

  it('are listed, property by property, in the theming guide', () => {
    const guide = readFileSync(GUIDE, 'utf8');
    assert.equal(guide.replace(/\r/g, ''), themingGuide(), 'run node tools/styles/theming-guide.mjs');
    for (const name of FILES) {
      for (const [property] of readFileSync(kit(name), 'utf8').matchAll(/--xy-[\w-]+[\w]/g)) {
        assert.ok(guide.includes(`\`${property}\``), property);
      }
    }
  });
});

describe('stylelint', () => {
  const lint = (options) => stylelint.lint({ configFile: join(root, 'tools/styles/stylelint.config.mjs'), ...options });
  const rules = async (code, codeFilename) =>
    (await lint({ code, codeFilename })).results[0].warnings.map((warning) => warning.rule);

  it('accepts the stylesheets', async () => {
    const result = await lint({ files: [...FILES.map(kit), primitives].map((f) => f.replaceAll('\\', '/')) });
    assert.deepEqual(
      result.results.flatMap((r) => r.warnings.map((w) => `${r.source}:${w.line} ${w.text}`)),
      [],
    );
  });

  it('rejects a kit selector that does not start with .angular-flow', async () => {
    const found = await rules('.angular-flow__node,\n.node {\n  top: 0;\n}\n', kit('x.css'));
    assert.deepEqual(found, ['selector-disallowed-list']);
  });

  it('rejects colour, font and spacing in the stylesheet of the primitives', async () => {
    const found = await rules('.wl-node {\n  color: red;\n  font-size: 1px;\n  margin: 0;\n}\n', primitives);
    assert.deepEqual(found, Array(3).fill('property-allowed-list'));
  });
});

describe('in a browser', () => {
  let browser;
  before(async () => (browser = await chromium.launch()));
  after(() => browser?.close());

  /** Computed style values of the first match of each `[selector, property]`. */
  async function styles(url, queries, options = {}, prepare) {
    const page = await browser.newPage(options);
    try {
      await page.goto(url);
      if (prepare) await page.evaluate(prepare);
      const values = [];
      for (const [selector, property] of queries) {
        const element = page.locator(selector).first();
        values.push(await element.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property));
      }
      return values;
    } finally {
      await page.close();
    }
  }

  it('gives a flow the look with one stylesheet, and lets application styles win', async () => {
    // base.css is the minimal theme of upstream: a border and a colour, but no size or padding.
    for (const [sheet, size] of [
      ['style', ['10px', '150px']],
      ['base', ['0px', undefined]],
      ['xy-theme', ['10px', '150px']],
    ]) {
      const [pane, position, border, padding, width, wide] = await styles(`${smoke('index.html')}?sheet=${sheet}`, [
        ['.angular-flow__pane', 'z-index'],
        ['.angular-flow__node', 'position'],
        ['.angular-flow__node-input', 'border-top-width'],
        ['.angular-flow__node-input', 'padding-top'],
        ['.angular-flow__node-input', 'width'],
        ['.wide', 'width'],
      ]);
      assert.deepEqual([pane, position, border, padding, wide], ['1', 'absolute', '1px', size[0], '200px'], sheet);
      if (size[1]) assert.equal(width, size[1], sheet);
    }
  });

  it('restyles a flow when a custom property is set on an ancestor', async () => {
    const [plain, themed] = await styles(
      smoke('index.html'),
      [
        ['#plain .angular-flow__node', 'background-color'],
        ['#brand .angular-flow__node', 'background-color'],
      ],
      { colorScheme: 'light' },
    );
    assert.deepEqual([plain, themed], ['rgb(255, 255, 255)', 'rgb(253, 246, 227)']);
  });

  const light = 'rgb(255, 255, 255)';
  const dark = 'rgb(30, 30, 30)';
  const background = [['#plain .angular-flow__node', 'background-color']];
  const set = (code) => new Function(code);

  it('follows the colour scheme of the system without any script', async () => {
    for (const [colorScheme, expected] of [
      ['light', light],
      ['dark', dark],
    ]) {
      const options = { colorScheme, javaScriptEnabled: false };
      const found = await styles(
        smoke('index.html'),
        [...background, ['#forced-dark .angular-flow__node', 'background-color']],
        options,
      );
      assert.deepEqual(found, [expected, dark]);
    }
  });

  it('follows data-theme and the dark or light class of the page, and the class on the flow wins', async () => {
    const cases = [
      ['light', "document.body.dataset.theme = 'dark'", dark],
      ['dark', "document.body.dataset.theme = 'light'", light],
      ['light', "document.body.className = 'dark'", dark],
      ['dark', "document.body.className = 'light'", light],
      ['light', "document.body.className = 'light'; plain.classList.add('dark')", dark],
      ['dark', "document.body.dataset.theme = 'dark'; plain.classList.add('light')", light],
    ];
    for (const [colorScheme, code, expected] of cases) {
      const [found] = await styles(smoke('index.html'), background, { colorScheme }, set(code));
      assert.equal(found, expected, code);
    }
  });

  it('builds a working headless canvas from primitives.css alone', async () => {
    const found = await styles(smoke('headless.html'), [
      ['.wl-flow', 'touch-action'],
      ['.wl-pane', 'z-index'],
      ['.wl-pane', 'touch-action'],
      ['.wl-viewport', 'transform-origin'],
      ['.wl-viewport', 'pointer-events'],
      ['.wl-node', 'position'],
      ['.wl-node', 'pointer-events'],
      ['.wl-node', 'user-select'],
      ['.wl-node', 'touch-action'],
      ['.wl-handle', 'pointer-events'],
      ['.wl-edge-layer path', 'pointer-events'],
      ['.wl-node', 'background-color'],
    ]);
    assert.deepEqual(found, [
      'none',
      '1',
      'none',
      '0px 0px',
      'none',
      'absolute',
      'all',
      'none',
      'none',
      'all',
      'visiblestroke',
      'rgba(0, 0, 0, 0)',
    ]);
  });

  it('keeps the --xy-* variables working under provideCssVarNamespacing()', async () => {
    // A real application, compiled just in time: a global stylesheet, component styles and a binding.
    const application = `
      import '@angular/compiler';
      import { Component, ViewEncapsulation, provideZonelessChangeDetection } from '@angular/core';
      import { bootstrapApplication, provideCssVarNamespacing } from '@angular/platform-browser';

      class App {}
      Component({
        selector: 'app-root',
        encapsulation: ViewEncapsulation.None,
        styles: \`
          .prefixed { --global--xy-node-background-color: rgb(1, 2, 3); }
          .unprefixed { --xy-node-background-color: rgb(4, 5, 6); }
        \`,
        host: { '[attr.data-ready]': 'true' },
        template: \`
          <div class="angular-flow">
            <div class="angular-flow__node angular-flow__node-default" id="default">default</div>
            <div class="prefixed"><div class="angular-flow__node angular-flow__node-default" id="prefixed"></div></div>
            <div class="unprefixed"><div class="angular-flow__node angular-flow__node-default" id="unprefixed"></div></div>
            <div [style.--global--xy-node-background-color]="'rgb(7, 8, 9)'">
              <div class="angular-flow__node angular-flow__node-default" id="bound"></div>
            </div>
          </div>\`,
      })(App);
      bootstrapApplication(App, { providers: [provideZonelessChangeDetection(), provideCssVarNamespacing('app')] });
    `;
    const bundle = await build({
      stdin: { contents: application, resolveDir: root },
      bundle: true,
      write: false,
      format: 'iife',
      logLevel: 'silent',
    });
    const page = await browser.newPage({ colorScheme: 'light' });
    try {
      await page.setContent('<app-root></app-root>');
      await page.addStyleTag({ content: readFileSync(kit('style.css'), 'utf8') });
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.locator('app-root[data-ready]').waitFor({ state: 'attached' });
      const found = {};
      for (const id of ['default', 'prefixed', 'unprefixed', 'bound']) {
        found[id] = await page.locator(`#${id}`).evaluate((el) => getComputedStyle(el).backgroundColor);
      }
      assert.deepEqual(found, {
        default: 'rgb(255, 255, 255)',
        prefixed: 'rgb(1, 2, 3)',
        // Namespaced to --app_xy-…, so it never reaches the flow: the rule the guide documents.
        unprefixed: 'rgb(255, 255, 255)',
        bound: 'rgb(7, 8, 9)',
      });
    } finally {
      await page.close();
    }
  });
});
