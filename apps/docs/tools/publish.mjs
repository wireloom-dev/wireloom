// Puts the built site on the branch gh-pages, as one commit after the last one.
//   node apps/docs/tools/publish.mjs [directory] [remote]
// The branch has only the files of the site. Nothing in the checkout changes, and without a difference there is no commit.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [site = 'dist/pages/browser', remote = 'origin'] = process.argv.slice(2);
const branch = 'gh-pages';

if (!existsSync(join(site, 'index.html')) || !existsSync(join(site, '.nojekyll'))) {
  console.error(`publish: there is no built site in ${site}. Run "pnpm site:build" first.`);
  process.exit(1);
}

const git = (args, env = {}) =>
  execFileSync('git', args, { encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 1 << 26 }).trim();

const source = git(['rev-parse', '--short', 'HEAD']);
const temporary = mkdtempSync(join(tmpdir(), 'wireloom-site-'));
try {
  // An index of its own: the files become a tree without a checkout of the branch.
  const files = {
    GIT_DIR: git(['rev-parse', '--absolute-git-dir']),
    GIT_WORK_TREE: resolve(site),
    GIT_INDEX_FILE: join(temporary, 'index'),
  };
  git(['-c', 'core.autocrlf=false', '-C', site, 'add', '--all', '--force', '.'], files);
  const tree = git(['write-tree'], files);

  const [parent] = git(['ls-remote', '--heads', remote, `refs/heads/${branch}`]).split(/\s/);
  if (parent) git(['fetch', '--quiet', '--no-tags', '--depth=1', remote, parent]);
  if (parent && git(['rev-parse', `${parent}^{tree}`]) === tree) {
    console.log(`publish: ${branch} already has this site.`);
  } else {
    const commit = git(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', `site: ${source}`]);
    // No force: when somebody else was faster, this fails and says so.
    git(['push', '--quiet', remote, `${commit}:refs/heads/${branch}`]);
    console.log(`publish: ${branch} is ${commit.slice(0, 7)}, the site of ${source}.`);
  }
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
