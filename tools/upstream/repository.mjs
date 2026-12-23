// Reads the public xyflow repository as data. The cache is a bare git repository outside this
// workspace: it has no working tree, so no upstream file ever exists on disk under its own name and
// nothing can import or run one. Files are handed out as buffers.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));

/** Where the cache lives; `WIRELOOM_UPSTREAM_CACHE` overrides it. Throws for a place that is not safe. */
export function cacheDirectory(env = process.env) {
  const base = env.XDG_CACHE_HOME || env.LOCALAPPDATA || join(homedir(), '.cache');
  const directory = resolve(env.WIRELOOM_UPSTREAM_CACHE || join(base, 'wireloom', 'upstream.git'));
  const fromRoot = relative(root, directory);
  if (!isAbsolute(fromRoot) && fromRoot.split(sep)[0] !== '..') {
    throw new Error(`the upstream cache must be outside the repository, not ${directory}`);
  }
  if (directory.split(sep).includes('node_modules')) {
    throw new Error(`the upstream cache must not be in a directory modules are loaded from: ${directory}`);
  }
  return directory;
}

/** Git, without anything inherited that could point it at another repository, and without hooks. */
export function git(args, { cwd, input } = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
  const result = spawnSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
    cwd,
    input,
    env: { ...env, GIT_TERMINAL_PROMPT: '0' },
    maxBuffer: 2 ** 30,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`git ${args[0]}: ${result.stderr.toString().trim()}`);
  return result.stdout;
}

/** The upstream repository at `url`, fetched on demand, one commit at a time. */
export function openUpstream({ url, directory = cacheDirectory() }) {
  const run = (args, input) => git([`--git-dir=${directory}`, ...args], { input });
  const has = (commit) => {
    try {
      run(['cat-file', '-e', `${commit}^{tree}`]);
      return true;
    } catch {
      return false;
    }
  };

  if (!existsSync(join(directory, 'HEAD'))) {
    mkdirSync(directory, { recursive: true });
    git(['init', '--quiet', '--bare', directory]);
  }

  return {
    /** The commit a tag, a branch or a full commit id stands for, with its files in the cache. */
    fetch(ref) {
      if (!/^[\w@][\w@./+-]*$/.test(ref)) throw new Error(`"${ref}" is not a tag, a branch or a commit`);
      let commit = ref;
      if (!/^[0-9a-f]{40}$/.test(ref)) {
        const names = [`refs/tags/${ref}^{}`, `refs/tags/${ref}`, `refs/heads/${ref}`];
        const found = new Map(
          run(['ls-remote', url, ...names])
            .toString()
            .split('\n')
            .filter(Boolean)
            .map((line) => line.split('\t').reverse()),
        );
        commit = names.map((name) => found.get(name)).find(Boolean);
        if (!commit) throw new Error(`${url} has no tag or branch "${ref}"`);
      }
      if (!has(commit)) {
        // The ref keeps the objects from being pruned.
        run(['fetch', '--quiet', '--no-tags', '--depth=1', url, `+${commit}:refs/wireloom/${commit}`]);
      }
      return commit;
    },

    /** `path -> git blob id` of the regular files below `prefix` that `filter` accepts. */
    list(commit, prefix = '', filter = () => true) {
      const files = new Map();
      const entries = run(['ls-tree', '-r', '-z', commit, ...(prefix ? ['--', prefix] : [])]).toString();
      for (const entry of entries.split('\0').filter(Boolean)) {
        const [, mode, blob, path] = /^(\d+) \w+ ([0-9a-f]+)\t([\s\S]*)$/.exec(entry);
        if (mode.startsWith('100') && filter(path)) files.set(path, blob);
      }
      return files;
    },

    /** `path -> contents` for the result of `list`. */
    read(files) {
      const output = run(['cat-file', '--batch'], [...files.values()].map((blob) => `${blob}\n`).join(''));
      const contents = new Map();
      let at = 0;
      for (const path of files.keys()) {
        const end = output.indexOf(10, at);
        const size = Number(output.toString('utf8', at, end).split(' ')[2]);
        contents.set(path, output.subarray(end + 1, end + 1 + size));
        at = end + 1 + size + 1;
      }
      return contents;
    },

    /** `[{ status, path, from? }]` between two commits; `from` is the old path of a renamed file. */
    changes(before, after) {
      const fields = run(['diff-tree', '-r', '-z', '-M', '--name-status', before, after]).toString().split('\0');
      const found = [];
      for (let at = 0; at < fields.length - 1; ) {
        const status = fields[at++][0];
        const from = status === 'R' || status === 'C' ? fields[at++] : undefined;
        found.push({ status, path: fields[at++], ...(from && { from }) });
      }
      return found;
    },
  };
}
