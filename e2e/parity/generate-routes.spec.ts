// The generator of the page registry, run on applications that exist only for the test.
import { expect, test } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { root } from './ratchet/playwright-cli';

/** Generates the registry of an application with these files. */
function generate(...files: string[]): { status: number | null; errors: string; registry: () => string } {
  const app = test.info().outputPath('app');
  for (const file of ['shell/shell.ts', ...files]) {
    mkdirSync(dirname(join(app, file)), { recursive: true });
    writeFileSync(join(app, file), '');
  }
  const script = join(root, 'tools/examples/generate-routes.mjs');
  const { status, stderr } = spawnSync(process.execPath, [script, app], { encoding: 'utf8' });
  return { status, errors: stderr, registry: () => readFileSync(join(app, 'examples.generated.ts'), 'utf8') };
}

test('a page is a directory and nothing else', () => {
  const { status, registry } = generate(
    'examples/nodes/custom-node/custom-node.ts',
    'examples/nodes/custom-node/helper.ts',
    'generic-tests/generic-page.ts',
    'generic-tests/pane/general/general.ts',
  );
  expect(status).toBe(0);
  expect(registry().match(/\{ group: .*\}/g)).toEqual([
    `{ group: 'nodes', name: 'custom-node', load: () => import('./examples/nodes/custom-node/custom-node') }`,
    `{ group: 'pane', name: 'general', load: () => import('./generic-tests/pane/general/general') }`,
  ]);
});

test('an application without pages has an empty registry', () => {
  const { status, registry } = generate();
  expect(status).toBe(0);
  expect(registry()).not.toContain('group:');
});

test('two examples with one name fail, because they would have one address', () => {
  const { status, errors } = generate('examples/a/same/same.ts', 'examples/b/same/same.ts');
  expect(status).toBe(1);
  expect(errors).toContain('examples/b/same: /examples/same is taken by examples/a/same');
});

test('test pages of two areas may share a name', () => {
  expect(generate('generic-tests/a/same/same.ts', 'generic-tests/b/same/same.ts').status).toBe(0);
});

test('a directory without its component, or with a name no address has, fails', () => {
  const { status, errors } = generate('examples/a/Wrong/other.ts');
  expect(status).toBe(1);
  expect(errors).toContain('examples/a/Wrong: a page has a kebab-case name');
  expect(errors).toContain('examples/a/Wrong/Wrong.ts is missing');
});
