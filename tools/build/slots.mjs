// At most two heavy steps (application builds, browser runs) at the same time on one machine,
// across every worktree of this clone. A slot is a file in the shared git directory that holds the
// process id of its owner; a slot whose owner is gone is free again.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { root } from './run.mjs';

export const SLOTS = 2;

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

/** Takes the slot when it is free. */
function take(file) {
  try {
    writeFileSync(file, String(process.pid), { flag: 'wx' });
    return true;
  } catch (error) {
    // On Windows a file that is being given back is in between for a moment: neither there nor gone.
    if (error.code !== 'EEXIST' && error.code !== 'EBUSY' && error.code !== 'EPERM') throw error;
  }
  try {
    const owner = Number(readFileSync(file, 'utf8'));
    // An empty file belongs to a process that is writing its id right now.
    if (owner > 0 && !isAlive(owner)) rmSync(file, { force: true });
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'EBUSY' && error.code !== 'EPERM') throw error;
  }
  return false;
}

export function slotsDirectory() {
  const common = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim();
  return join(resolve(root, common), 'wireloom-slots');
}

/** Waits for a free slot, runs `work`, and gives the slot back whatever happens. */
export async function withSlot(work, { directory = slotsDirectory(), slots = SLOTS, interval = 250 } = {}) {
  mkdirSync(directory, { recursive: true });
  const files = Array.from({ length: slots }, (_, index) => join(directory, `slot-${index}`));
  let mine;
  while (!(mine = files.find(take))) await sleep(interval);
  try {
    return await work();
  } finally {
    rmSync(mine, { force: true });
  }
}
