// Records the public API of every entry point in api/*.api.md.
//   pnpm api:check    fail when the build disagrees with a golden
//   pnpm api:update   rewrite the goldens (commit them with the change that caused them)
import { CompilerState, Extractor, ExtractorConfig, ExtractorLogLevel } from '@microsoft/api-extractor';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { entryPoints } from './packages.mjs';
import { root } from './run.mjs';

const update = process.argv.includes('--update');
const reportFolder = join(root, 'api');
mkdirSync(reportFolder, { recursive: true });

/** Every exported symbol has TSDoc; the compiler-generated `ɵ` members cannot have any. */
function isUndocumented(report) {
  if (!existsSync(report)) return false;
  return /\/\/ \(undocumented\)\r?\n(?![^\n]*ɵ)/.test(readFileSync(report, 'utf8'));
}

const undocumented = [];
const stale = [];
const expected = new Set();
const entries = entryPoints();
// One program for all of them: each would read the types of Angular and of the browser again.
let compilerState;
for (const entry of entries) {
  const reportFileName = `${entry.id}.api.md`;
  expected.add(reportFileName);
  const projectFolder = join(root, 'dist', entry.pkg);
  const config = ExtractorConfig.prepare({
    configObjectFullPath: undefined,
    packageJsonFullPath: join(projectFolder, 'package.json'),
    configObject: {
      projectFolder,
      mainEntryPointFilePath: entry.types,
      newlineKind: 'lf',
      compiler: {
        overrideTsconfig: {
          compilerOptions: {
            target: 'ES2022',
            module: 'preserve',
            moduleResolution: 'bundler',
            lib: ['ES2022', 'DOM'],
            types: [],
            strict: true,
            skipLibCheck: true,
          },
          files: entries.map(({ types }) => types),
        },
      },
      apiReport: {
        enabled: true,
        reportFolder,
        reportTempFolder: join(root, 'dist/api-temp'),
        reportFileName,
      },
      docModel: { enabled: false },
      dtsRollup: { enabled: false },
      tsdocMetadata: { enabled: false },
    },
  });
  compilerState ??= CompilerState.create(config, { additionalEntryPoints: entries.map(({ types }) => types) });
  const missing = !existsSync(join(reportFolder, reportFileName));
  const result = Extractor.invoke(config, {
    compilerState,
    localBuild: update,
    messageCallback: (message) => {
      // Release tags are not used: every export of an entry point is public.
      if (message.messageId === 'ae-missing-release-tag' || message.messageId.startsWith('console-')) {
        message.logLevel = ExtractorLogLevel.None;
      }
    },
  });
  if (!result.succeeded) process.exit(1);
  if (!update && isUndocumented(join(reportFolder, reportFileName))) undocumented.push(reportFileName);
  if (!update && (missing || result.apiReportChanged)) stale.push(reportFileName);
}

if (undocumented.length > 0) {
  console.error(`api: exported symbols without TSDoc, see "(undocumented)" in api/${undocumented.join(', api/')}.`);
  process.exit(1);
}

for (const file of readdirSync(reportFolder)) {
  if (expected.has(file)) continue;
  if (update) rmSync(join(reportFolder, file));
  else stale.push(`${file} (no such entry point)`);
}

if (stale.length > 0) {
  console.error(`api: the build disagrees with api/${stale.join(', api/')}.\nRun \`pnpm api:update\` and commit.`);
  process.exit(1);
}
console.log(`api: ${expected.size} entry points ${update ? 'recorded' : 'match their goldens'}.`);
