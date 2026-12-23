import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { withSlot } from './slots.mjs';

const options = (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'wireloom-slots-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return { directory, slots: 2, interval: 5 };
};

test('never more than two at once, and everybody gets a turn', async (t) => {
  const settings = options(t);
  let running = 0;
  let most = 0;
  const work = async () => {
    most = Math.max(most, ++running);
    await sleep(20);
    running--;
  };
  await Promise.all(Array.from({ length: 7 }, () => withSlot(work, settings)));
  assert.equal(most, 2);
  assert.deepEqual(readdirSync(settings.directory), []);
});

test('a slot is given back when the work fails', async (t) => {
  const settings = options(t);
  await assert.rejects(
    withSlot(() => Promise.reject(new Error('boom')), settings),
    /boom/,
  );
  assert.deepEqual(readdirSync(settings.directory), []);
});

test('the slot of a process that is gone is free', async (t) => {
  const settings = options(t);
  for (const name of ['slot-0', 'slot-1']) writeFileSync(join(settings.directory, name), '2147483646');
  assert.equal(await withSlot(() => 'done', settings), 'done');
});
