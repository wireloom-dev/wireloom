#!/usr/bin/env node
// Live status of the plan, derived only from git (no status file to keep in sync, nothing to merge).
//
//   node tools/plan/board.mjs            full board
//   node tools/plan/board.mjs --ready    only the work packages an agent can claim right now
//   node tools/plan/board.mjs --json     machine-readable, for orchestrators
//   node tools/plan/board.mjs --icr      open interface change requests across all branches
import { branchName, fileName, git, loadManifest, mainRef, planStatus } from './lib.mjs';

const args = new Set(process.argv.slice(2));
const { workPackages, waves } = await loadManifest();
const status = planStatus(workPackages);

const rows = workPackages.map((wp) => ({
  id: wp.id,
  slug: wp.slug,
  title: wp.title,
  wave: wp.wave,
  size: wp.size,
  role: wp.role,
  branch: branchName(wp),
  brief: `plan/work-packages/${fileName(wp)}`,
  ...status.get(wp.id),
}));

if (args.has('--json')) {
  console.log(JSON.stringify({ main: mainRef(), workPackages: rows }, null, 2));
  process.exit(0);
}

const marks = { done: '[x]', claimed: '[~]', ready: '[ ]', blocked: ' . ' };
const describe = (row) => {
  const who = row.role === 'integrator' ? ' (integrator)' : '';
  if (row.state === 'blocked') return `${row.title}${who}  <- waits for ${row.missing.join(', ')}`;
  if (row.state === 'claimed') return `${row.title}${who}  @ ${row.branch}`;
  return `${row.title}${who}`;
};

if (args.has('--icr')) {
  // Open interface change requests: files under plan/icr that exist on a work package branch but
  // not on main yet, plus files on main whose status line still says "open".
  const main = mainRef();
  const lines = (output) => (output ? output.split(/\r?\n/).filter(Boolean) : []);
  const icrFiles = (ref) =>
    lines(git(['ls-tree', '-r', '--name-only', ref, 'plan/icr'], { allowFailure: true })).filter((file) => /\/WP-\d{3}/.test(file));
  const open = [];
  const merged = new Set(main ? icrFiles(main) : []);
  for (const file of merged) {
    if (/^Status:\s*open\b/im.test(git(['show', `${main}:${file}`], { allowFailure: true }) ?? '')) open.push(`${file}  (on main)`);
  }
  const branches = lines(git(['for-each-ref', '--format=%(refname)', 'refs/heads/wp', 'refs/remotes'], { allowFailure: true }));
  const seen = new Set();
  for (const ref of branches.filter((candidate) => /\/wp\/\d{3}-/.test(candidate))) {
    for (const file of icrFiles(ref)) {
      if (merged.has(file) || seen.has(file)) continue;
      seen.add(file);
      open.push(`${file}  (on ${ref.replace(/^refs\/(heads|remotes)\//, '')})`);
    }
  }
  console.log(open.length === 0 ? 'No open interface change requests.' : open.join('\n'));
  process.exit(0);
}

if (args.has('--ready')) {
  const ready = rows.filter((row) => row.state === 'ready');
  if (ready.length === 0) console.log('Nothing is ready to claim. Run without --ready to see what is in progress.');
  for (const row of ready) console.log(`${row.id}  ${row.size.padEnd(2)}  ${row.role.padEnd(10)}  ${row.brief}`);
  process.exit(0);
}

const count = (state) => rows.filter((row) => row.state === state).length;
console.log(`main: ${mainRef() ?? '(no commits yet)'}`);
console.log(`done ${count('done')} · claimed ${count('claimed')} · ready ${count('ready')} · blocked ${count('blocked')} · total ${rows.length}\n`);
for (const wave of waves) {
  console.log(`Wave ${wave.id} · ${wave.title}`);
  for (const row of rows.filter((candidate) => candidate.wave === wave.id)) {
    console.log(`  ${marks[row.state]} ${row.id} ${row.size.padEnd(2)} ${describe(row)}`);
  }
  console.log('');
}
console.log('[x] done   [~] claimed   [ ] ready to claim    .  blocked');
