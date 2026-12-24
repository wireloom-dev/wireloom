// The lists of upstream tests that must pass (passing/*.txt), and the rule that a line never goes away.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Where the lists are, from the root of the repository. */
const DIRECTORY = 'e2e/parity/passing';

/** The entries of one list: a title path per line, `#` starts a comment line. */
function entriesOf(text: string): string[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  return lines.filter((line) => line !== '' && !line.startsWith('#'));
}

/** The union of the lists in a directory. */
export function readPassing(directory: string): string[] {
  const files = readdirSync(directory).filter((name) => name.endsWith('.txt'));
  return [...new Set(files.flatMap((name) => entriesOf(readFileSync(join(directory, name), 'utf8'))))].sort();
}

/**
 * The entries `main` had where this branch started and the working tree has no more. Always empty on
 * the branch of an integrator work package, and on `main`.
 *
 * @param repository - the root of a clone
 * @param branch - the branch that is checked, the current one by default
 */
export function removedEntries(repository: string, branch = currentBranch(repository)): string[] {
  const git = (...args: string[]): string =>
    execFileSync('git', args, { cwd: repository, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

  if (isIntegratorBranch(repository, branch)) return [];
  const refs = git('for-each-ref', '--format=%(refname)', 'refs/remotes/origin/main', 'refs/heads/main').split('\n');
  const main = refs.find((ref) => ref.startsWith('refs/remotes/')) ?? refs[0];
  if (!main) throw new Error('There is no main branch to compare the passing lists with.');

  const start = git('merge-base', main, 'HEAD');
  const files = git('ls-tree', '-r', '--name-only', start, `${DIRECTORY}/`).split('\n');
  const before = files
    .filter((file) => file.endsWith('.txt'))
    .flatMap((file) => entriesOf(git('show', `${start}:${file}`)));
  const now = new Set(readPassing(join(repository, DIRECTORY)));
  return [...new Set(before)].filter((entry) => !now.has(entry)).sort();
}

/** On a pull request CI checks out a merge commit, and names the branch in the environment. */
function currentBranch(repository: string): string {
  const fromCi = process.env['GITHUB_HEAD_REF'];
  if (fromCi) return fromCi;
  return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repository, encoding: 'utf8' }).trim();
}

function isIntegratorBranch(repository: string, branch: string): boolean {
  const id = /^wp\/(\d{3})-/.exec(branch)?.[1];
  if (!id) return false;
  const manifest = JSON.parse(readFileSync(join(repository, 'plan/manifest.json'), 'utf8')) as {
    workPackages: { id: string; role?: string }[];
  };
  return manifest.workPackages.some(
    (workPackage) => workPackage.id === `WP-${id}` && workPackage.role === 'integrator',
  );
}
