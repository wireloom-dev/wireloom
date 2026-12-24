// The self-test of the ratchet, and the two rules about the lists that a run cannot check.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { declaredSkip, readSource, unreadableSkips } from './declared-skips';
import { readPassing, removedEntries } from './passing';
import { playwright, root, type Result } from './playwright-cli';
import { SEPARATOR } from './projects';

const VENDORED = join(root, 'upstream/tests/playwright/e2e');

test.describe('the ratchet, around a throw-away spec', () => {
  const SOUND = 'throw-away.fixture.ts › A suite › sound (a+b)';

  /** Runs the throw-away specs with the given lists. */
  function run(lists: Record<string, string>, env: NodeJS.ProcessEnv): Result {
    const directory = test.info().outputPath('passing');
    mkdirSync(directory, { recursive: true });
    for (const [name, text] of Object.entries(lists)) writeFileSync(join(directory, name), text);
    return playwright(['-c', 'e2e/parity/ratchet/self-test/playwright.config.ts'], {
      SELF_TEST_PASSING: directory,
      SELF_TEST_OUTPUT: test.info().outputPath('results'),
      PARITY_REPORT: '1',
      ...env,
    });
  }

  test('an unlisted failing test does not fail the build, and is reported', () => {
    const { status, output } = run({ 'WP-900.txt': `# a comment\n\n${SOUND}\n` }, { SELF_TEST_BROKEN: 'unfinished' });
    expect(output).toContain('passing A suite › sound (a+b)\n');
    expect(output).toContain('pending A suite › unfinished\n');
    expect(output).toContain('pending A suite › sound (a+b) twice (passes, not listed yet)\n');
    expect(output).toContain('skipped A suite › of another framework (React only)\n');
    expect(output).toMatch(/total +1 passing +2 pending +1 skipped\n/);
    expect(status).toBe(0);
  });

  test('with empty lists everything is pending and the build passes', () => {
    const { status, output } = run({ 'WP-900.txt': '# nothing yet\n' }, { SELF_TEST_BROKEN: 'sound,unfinished' });
    expect(output).toMatch(/total +0 passing +3 pending +1 skipped\n/);
    expect(status).toBe(0);
  });

  test('a listed test that breaks fails the build, whichever file lists it', () => {
    const lists = { 'WP-900.txt': SOUND, 'WP-901.txt': `${SOUND} twice` };
    const { status, output } = run(lists, { SELF_TEST_BROKEN: 'sound twice,unfinished' });
    expect(output).toContain(`${SOUND} twice [none]: listed in e2e/parity/passing, and does not pass`);
    expect(output).toMatch(/total +1 passing +1 pending +1 skipped +1 FAILING\n/);
    expect(status).toBe(1);
  });

  test('a test of our own that breaks fails the build', () => {
    const { status, output } = run({}, { SELF_TEST_BROKEN: 'ours' });
    expect(output).toContain('own.fixture.ts › ours [none]: fails');
    expect(status).toBe(1);
  });
});

test.describe('the lists', () => {
  /** A clone with one line on `main`, on a branch with `lines` instead. */
  function repository(branch: string, lines: string): string {
    const directory = test.info().outputPath('repository');
    const passing = join(directory, 'e2e/parity/passing');
    mkdirSync(passing, { recursive: true });
    mkdirSync(join(directory, 'plan'));
    const git = (...args: string[]): string => execFileSync('git', args, { cwd: directory, encoding: 'utf8' }).trim();
    const workPackages = [
      { id: 'WP-900', role: 'agent' },
      { id: 'WP-901', role: 'integrator' },
    ];
    writeFileSync(join(directory, 'plan/manifest.json'), JSON.stringify({ workPackages }));
    writeFileSync(join(passing, 'WP-800.txt'), '# a comment\na.spec.ts › one\na.spec.ts › two\n');
    git('init', '--quiet', '--initial-branch=main');
    git('add', '.');
    // Written without `git commit`, so the configuration of the machine plays no part.
    const identity = ['-c', 'user.name=self-test', '-c', 'user.email=self-test@localhost'];
    git('update-ref', 'refs/heads/main', git(...identity, 'commit-tree', '-m', 'lists', git('write-tree')));
    git('checkout', '--quiet', '-b', branch);
    writeFileSync(join(passing, 'WP-800.txt'), lines);
    return directory;
  }

  test('an entry a branch removes is found', () => {
    const clone = repository('wp/900-feature', '# another comment\na.spec.ts › two\n');
    expect(removedEntries(clone)).toEqual(['a.spec.ts › one']);
    expect(removedEntries(clone, 'wp/900-feature')).toEqual(['a.spec.ts › one']);
  });

  test('an entry may move to another file, and the integrator may remove one', () => {
    const clone = repository('wp/900-feature', 'a.spec.ts › two\n');
    expect(removedEntries(clone, 'wp/901-stabilise')).toEqual([]);
    writeFileSync(join(clone, 'e2e/parity/passing/WP-900.txt'), 'a.spec.ts › one\n');
    expect(removedEntries(clone, 'wp/900-feature')).toEqual([]);
  });

  test('this branch removes no entry', () => {
    expect(removedEntries(root), 'only the integrator removes an entry of e2e/parity/passing').toEqual([]);
  });

  test('every entry names one test of the vendored suite', () => {
    const { stdout } = playwright(['-c', 'e2e/parity/playwright.config.ts', '--list', '--reporter=json'], {
      E2E_BROWSERS: 'chromium',
    });
    const { suites } = JSON.parse(stdout) as { suites: JsonSuite[] };
    const titles = new Map<string, string[]>();
    for (const { path, project } of suites.flatMap((suite) => testsOf(suite, []))) {
      titles.set(project, [...(titles.get(project) ?? []), path]);
    }
    // The whole suite was read: a test is either listed or pending.
    const known = [titles.get('required-chromium') ?? [], titles.get('pending-chromium') ?? []].flat();
    expect(known.length).toBeGreaterThan(50);
    expect((titles.get('required-chromium') ?? []).sort()).toEqual(readPassing(join(root, 'e2e/parity/passing')));
  });
});

test.describe('the skips of upstream', () => {
  const specs = readdirSync(VENDORED).filter((name) => name.endsWith('.spec.ts'));

  test('all have the form the report can read', () => {
    const unreadable = specs.filter((name) => unreadableSkips(readSource(join(VENDORED, name))) !== 0);
    expect(unreadable).toEqual([]);
  });

  test('are read from the source of a test that fails before it reaches them', () => {
    const source = [
      `test('one', async ({ browserName }) => {`,
      `  test.skip(browserName !== 'chromium', 'touch');`,
      `});`,
      `test('two', async () => {});`,
    ].join('\n');
    expect(declaredSkip(source, 1, 'firefox')).toBe('touch');
    expect(declaredSkip(source, 1, 'chromium')).toBeUndefined();
    expect(declaredSkip(source, 4, 'firefox')).toBeUndefined();
  });
});

interface JsonSuite {
  readonly title: string;
  readonly suites?: JsonSuite[];
  readonly specs: { readonly title: string; readonly tests: { readonly projectName: string }[] }[];
}

/** The title paths below a suite of the JSON report; the file is named without its directory. */
function testsOf(suite: JsonSuite, above: readonly string[]): { path: string; project: string }[] {
  const path = [...above, above.length === 0 ? (suite.title.split(/[\\/]/).at(-1) ?? '') : suite.title];
  return [
    ...suite.specs.flatMap(({ title, tests }) =>
      tests.map(({ projectName }) => ({ path: [...path, title].join(SEPARATOR), project: projectName })),
    ),
    ...(suite.suites ?? []).flatMap((inner) => testsOf(inner, path)),
  ];
}
