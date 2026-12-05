// End-to-end test of the multi-agent flow against a real git repository:
// board -> claim -> work in a worktree -> ownership check -> merge -> done -> dependents unblock,
// including the two races the protocol exists to prevent (same clone, different clones).
//
// Run with: node --test "tools/plan/*.test.mjs"
//
// The test is hermetic. It works in a temporary directory with a small fixture manifest and its own
// git configuration (fixed identity, no signing, no system or user settings), so it neither depends
// on nor uses the developer's git identity or signing key, and it never touches this repository.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const TOOLS = ['lib.mjs', 'board.mjs', 'claim.mjs', 'check-ownership.mjs'];

const FIXTURE_MANIFEST = `
export const waves = [{ id: 0, title: 'Fixture' }];
export const sharedPaths = ['plan/**', 'tools/plan/**'];
const wp = (id, slug, role, deps, owns) => ({ id, slug, title: slug, wave: 0, size: 'S', role, deps, owns });
export const workPackages = [
  wp('WP-000', 'bootstrap', 'integrator', [], ['src/**']),
  wp('WP-010', 'alpha', 'agent', ['WP-000'], ['src/alpha/**']),
  wp('WP-011', 'beta', 'agent', ['WP-000'], ['src/beta/**']),
  wp('WP-020', 'gamma', 'agent', ['WP-010'], ['src/gamma/**']),
  wp('WP-030', 'delta', 'agent', ['WP-000'], ['src/delta/**']),
  wp('WP-031', 'epsilon', 'agent', ['WP-000'], ['src/epsilon/**']),
];
`;

let sandbox;
let repo;
let env;

const run = (command, args, cwd) => spawnSync(command, args, { cwd, env, encoding: 'utf8' });

function gitIn(cwd, ...args) {
  const result = run('git', args, cwd);
  assert.equal(result.status, 0, `git ${args.join(' ')} failed:\n${result.stderr}`);
  return result.stdout.trim();
}
const git = (...args) => gitIn(repo, ...args);

/** Runs a plan tool from the copy inside `cwd`, because the tools locate the repository from their own path. */
const toolIn = (cwd, name, args = []) => run(process.execPath, [join(cwd, 'tools', 'plan', `${name}.mjs`), ...args], cwd);
const tool = (name, args = []) => toolIn(repo, name, args);

const toolAsync = (name, args) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [join(repo, 'tools', 'plan', `${name}.mjs`), ...args], { cwd: repo, env });
    let stderr = '';
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('close', (status) => resolve({ status, stderr }));
  });

function boardIn(cwd) {
  const result = toolIn(cwd, 'board', ['--json']);
  assert.equal(result.status, 0, result.stderr);
  return new Map(JSON.parse(result.stdout).workPackages.map((row) => [row.id, row]));
}
const board = () => boardIn(repo);

function write(root, file, content = 'x\n') {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function succeeds(result) {
  assert.equal(result.status, 0, `expected success, got:\n${result.stderr}`);
}

function fails(result, pattern, status = 1) {
  assert.equal(result.status, status, `expected exit ${status}, got ${result.status}:\n${result.stdout}${result.stderr}`);
  assert.match(result.stderr, pattern);
}

before(() => {
  sandbox = realpathSync(mkdtempSync(join(tmpdir(), 'plan-flow-')));
  repo = join(sandbox, 'repo');

  writeFileSync(
    join(sandbox, 'gitconfig'),
    ['[user]', '\tname = Plan Tooling Test', '\temail = plan-tooling-test@example.invalid', '[core]', '\tautocrlf = false', ''].join('\n'),
  );
  env = { ...process.env, GIT_CONFIG_GLOBAL: join(sandbox, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
  for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX', 'AGENT_NAME']) delete env[name];

  mkdirSync(join(repo, 'tools', 'plan'), { recursive: true });
  for (const file of TOOLS) copyFileSync(join(here, file), join(repo, 'tools', 'plan', file));
  write(repo, 'plan/manifest.mjs', FIXTURE_MANIFEST);
  write(repo, 'plan/PROTOCOL.md', '# fixture protocol\n');
  write(repo, '.gitignore', '.worktrees/\n');
  write(repo, 'README.md', '# fixture\n');

  succeeds(run('git', ['init', '-q', '-b', 'main', repo], sandbox));
  git('add', '-A');
  git('commit', '-q', '-m', 'chore: fixture');
});

after(() => {
  if (sandbox) rmSync(sandbox, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

test('a fresh plan: only the work package without dependencies is ready', () => {
  const rows = board();
  assert.equal(rows.get('WP-000').state, 'ready');
  assert.equal(rows.get('WP-010').state, 'blocked');
  assert.deepEqual(rows.get('WP-010').missing, ['WP-000']);
  assert.equal(rows.get('WP-020').state, 'blocked');

  const ready = tool('board', ['--ready']);
  succeeds(ready);
  assert.deepEqual(ready.stdout.trim().split(/\r?\n/).map((line) => line.split(/\s+/)[0]), ['WP-000']);
});

test('claim refuses unknown, blocked and integrator work packages', () => {
  fails(tool('claim', ['WP-999']), /not in the manifest/);
  fails(tool('claim', ['WP-010', '--as', 'ann']), /blocked by WP-000/);
  fails(tool('claim', ['WP-000', '--as', 'ann']), /integrator work package/);
  assert.equal(git('for-each-ref', 'refs/heads/wp'), '', 'a refused claim creates no branch');
});

test('a claim is a branch with one empty commit and leaves the working tree alone', () => {
  const main = git('rev-parse', 'main');
  succeeds(tool('claim', ['WP-000', '--integrator', '--as', 'lead']));

  const claim = git('rev-parse', 'refs/heads/wp/000-bootstrap');
  assert.equal(git('rev-parse', `${claim}^`), main, 'the claim commit sits directly on main');
  assert.equal(git('rev-parse', `${claim}^{tree}`), git('rev-parse', `${main}^{tree}`), 'and changes no file');
  assert.match(git('log', '-1', '--format=%B', claim), /^chore\(WP-000\): claim by lead\n/);
  assert.equal(git('rev-parse', '--abbrev-ref', 'HEAD'), 'main', 'HEAD did not move');
  assert.equal(git('status', '--porcelain'), '');

  assert.equal(board().get('WP-000').state, 'claimed');
  fails(tool('claim', ['WP-000', '--integrator', '--as', 'someone-else']), /already claimed/);
});

test('done means the report is on main, and that unblocks the dependents', () => {
  git('switch', '-q', 'wp/000-bootstrap');
  write(repo, 'plan/reports/WP-000.md', '# WP-000\n');
  write(repo, 'src/index.ts', 'export {};\n');
  write(repo, 'package.json', '{}\n'); // a root file: allowed for the integrator only
  succeeds(tool('check-ownership')); // infers WP-000 from the branch name
  git('add', '-A');
  git('commit', '-q', '-m', 'feat(WP-000): bootstrap');
  assert.equal(board().get('WP-000').state, 'claimed', 'a report on the branch is not done yet');

  git('switch', '-q', 'main');
  git('merge', '-q', '--no-ff', '-m', 'feat(WP-000): bootstrap', 'wp/000-bootstrap');

  const rows = board();
  assert.equal(rows.get('WP-000').state, 'done');
  assert.equal(rows.get('WP-010').state, 'ready');
  assert.equal(rows.get('WP-011').state, 'ready');
  assert.equal(rows.get('WP-020').state, 'blocked', 'WP-020 still waits for WP-010');
  fails(tool('claim', ['WP-000', '--integrator']), /already done/);
});

test('same clone: of several agents claiming one work package at once, exactly one wins', async () => {
  const names = ['ann', 'bob', 'cy', 'dee', 'eve', 'fay'];
  const attempts = await Promise.all(names.map((name) => toolAsync('claim', ['WP-011', '--as', name])));
  const winners = names.filter((_, index) => attempts[index].status === 0);
  assert.equal(winners.length, 1, `expected one winner, got ${winners.length}:\n${attempts.map((a) => a.stderr).join('')}`);
  assert.match(git('log', '-1', '--format=%B', 'refs/heads/wp/011-beta'), new RegExp(`claim by ${winners[0]}\\n`));
  for (const attempt of attempts.filter((candidate) => candidate.status !== 0)) {
    assert.match(attempt.stderr, /already (claimed|exists)/);
  }
});

test('ownership check: own paths and own drop files pass, everything else fails', () => {
  succeeds(tool('claim', ['WP-010', '--as', 'ann', '--worktree']));
  const tree = join(repo, '.worktrees', 'WP-010');
  assert.equal(gitIn(tree, 'rev-parse', '--abbrev-ref', 'HEAD'), 'wp/010-alpha');
  assert.equal(git('status', '--porcelain'), '', 'the worktree is invisible to the main checkout');

  const check = (...args) => toolIn(tree, 'check-ownership', args);
  succeeds(check());

  write(tree, 'src/alpha/a.ts');
  write(tree, 'plan/icr/WP-010-need.md', '# WP-010 needs something\n\nStatus: open\n');
  write(tree, 'plan/reports/WP-010.md', '# WP-010\n');
  succeeds(check());
  gitIn(tree, 'add', '-A');
  gitIn(tree, 'commit', '-q', '-m', 'feat(WP-010): alpha');
  succeeds(check());

  const rejected = [
    ['src/beta/b.ts', /owned by WP-000, WP-011/], // a sibling's directory
    ['src/index.ts', /owned by WP-000/], // sealed: its owner is done
    ['package.json', /shared path/], // every root file is shared
    ['plan/PROTOCOL.md', /shared path/], // a tracked shared file
    ['plan/icr/WP-011-foreign.md', /shared path/], // a drop file named after someone else
    ['docs/notes.md', /not owned by any work package/],
  ];
  for (const [file, reason] of rejected) {
    const path = join(tree, file);
    const original = existsSync(path) ? readFileSync(path) : null;
    write(tree, file, 'changed\n');
    const result = check();
    fails(result, reason);
    assert.ok(result.stderr.includes(file), `${file} must be named in the report`);
    if (original === null) rmSync(path);
    else writeFileSync(path, original);
  }
  succeeds(check());

  // Committed violations are caught as well as uncommitted ones.
  write(tree, 'src/beta/b.ts');
  gitIn(tree, 'add', '-A');
  gitIn(tree, 'commit', '-q', '-m', 'oops');
  fails(check(), /src\/beta\/b\.ts/);
  gitIn(tree, 'reset', '-q', '--hard', 'HEAD~1');
  succeeds(check());

  // The same changes judged as another work package are violations.
  fails(check('WP-011'), /src\/alpha\/a\.ts/);
  // Outside a work package branch the id cannot be inferred.
  fails(tool('check-ownership'), /not a work package branch/, 2);
});

test('open interface change requests on any branch are listed from the main checkout', () => {
  const listing = tool('board', ['--icr']);
  succeeds(listing);
  assert.match(listing.stdout, /plan\/icr\/WP-010-need\.md\s+\(on wp\/010-alpha\)/);
});

test('--force claims a blocked work package', () => {
  fails(tool('claim', ['WP-020', '--as', 'ann']), /blocked by WP-010/);
  succeeds(tool('claim', ['WP-020', '--as', 'ann', '--force']));
  assert.equal(board().get('WP-020').state, 'claimed');
});

test('the claim commit follows commit.gpgsign: signed when it is on, nothing claimed when signing fails', () => {
  // A stand-in for gpg that speaks just enough of its protocol for git to accept the signature.
  const signer = join(sandbox, 'fake-gpg');
  writeFileSync(
    signer,
    [
      '#!/bin/sh',
      'cat >/dev/null',
      "printf '%s\\n' '[GNUPG:] BEGIN_SIGNING' '[GNUPG:] SIG_CREATED D 1 8 00 0 0' >&2",
      "printf '%s\\n' '-----BEGIN PGP SIGNATURE-----' '' 'ZmFrZQ==' '-----END PGP SIGNATURE-----'",
      '',
    ].join('\n'),
  );
  chmodSync(signer, 0o755);
  git('config', 'commit.gpgsign', 'true');
  git('config', 'user.signingkey', 'TESTKEY');
  try {
    git('config', 'gpg.program', join(sandbox, 'no-such-gpg'));
    fails(tool('claim', ['WP-030', '--as', 'ann']), /could not sign the claim commit/);
    assert.equal(git('for-each-ref', 'refs/heads/wp/030-delta'), '', 'a claim that cannot be signed is not made');

    git('config', 'gpg.program', signer.replace(/\\/g, '/'));
    succeeds(tool('claim', ['WP-030', '--as', 'ann']));
    assert.match(git('cat-file', 'commit', 'refs/heads/wp/030-delta'), /^gpgsig -----BEGIN PGP SIGNATURE-----$/m);
  } finally {
    for (const key of ['commit.gpgsign', 'user.signingkey', 'gpg.program']) git('config', '--unset', key);
  }
});

test('different clones: the claim that loses the race is rejected by the remote and rolled back', () => {
  const origin = join(sandbox, 'origin.git');
  succeeds(run('git', ['init', '-q', '--bare', '-b', 'main', origin], sandbox));
  git('remote', 'add', 'origin', origin);
  git('push', '-q', 'origin', 'main');

  const other = join(sandbox, 'other');
  succeeds(run('git', ['clone', '-q', origin, other], sandbox));
  // The other clone does not learn about work package branches: the instant before a fetch.
  gitIn(other, 'config', 'remote.origin.fetch', '+refs/heads/main:refs/remotes/origin/main');
  assert.equal(boardIn(other).get('WP-031').state, 'ready');

  succeeds(tool('claim', ['WP-031', '--as', 'ann', '--push']));
  assert.notEqual(git('ls-remote', 'origin', 'refs/heads/wp/031-epsilon'), '', 'the claim is published');

  fails(toolIn(other, 'claim', ['WP-031', '--as', 'bob', '--push']), /origin already has wp\/031-epsilon/);
  assert.equal(gitIn(other, 'for-each-ref', 'refs/heads/wp'), '', 'the losing local claim is removed');
  assert.match(git('log', '-1', '--format=%B', 'refs/heads/wp/031-epsilon'), /claim by ann\n/, 'the winner is untouched');

  // After an ordinary fetch the other clone sees the claim and refuses up front.
  gitIn(other, 'config', 'remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*');
  fails(toolIn(other, 'claim', ['WP-031', '--as', 'bob', '--push']), /already claimed/);
  assert.equal(boardIn(other).get('WP-031').state, 'claimed');
});
