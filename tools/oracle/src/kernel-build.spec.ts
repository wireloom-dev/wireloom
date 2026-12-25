// The built kernel runs in plain Node, with nothing that a browser or Angular would define (US-000-04).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const project = fileURLToPath(new URL('../../../packages/kernel/tsconfig.lib.json', import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'wireloom-kernel-'));

describe('the built kernel', () => {
  afterAll(() => {
    rmSync(out, { recursive: true, force: true });
  });

  it('is imported and runs in plain Node', () => {
    const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
    execFileSync(process.execPath, [tsc, '-p', project, '--outDir', out]);
    writeFileSync(join(out, 'package.json'), '{ "type": "module" }');
    const script = `
      const { getStraightPath } = await import(${JSON.stringify(pathToFileURL(join(out, 'public-api.js')).href)});
      const [path] = getStraightPath({ sourceX: 0, sourceY: 0, targetX: 10, targetY: 0 });
      process.stdout.write(JSON.stringify([typeof window, typeof document, path]));
    `;
    const printed = execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
    expect(JSON.parse(printed)).toEqual(['undefined', 'undefined', expect.stringMatching(/^M/)]);
  });
});
