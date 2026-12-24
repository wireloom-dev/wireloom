// A stand-in for the vendored suite, for ratchet.spec.ts only. SELF_TEST_BROKEN names a test that fails.
import { expect, test } from '@playwright/test';

const broken = (title: string): boolean => (process.env['SELF_TEST_BROKEN'] ?? '').split(',').includes(title);

test.describe('A suite', () => {
  test('sound (a+b)', () => {
    expect(broken('sound')).toBe(false);
  });

  test('sound (a+b) twice', () => {
    expect(broken('sound twice')).toBe(false);
  });

  test('unfinished', () => {
    expect(broken('unfinished')).toBe(false);
  });

  test('of another framework', () => {
    test.skip(process.env['FRAMEWORK'] !== 'react', 'React only');
    expect(true).toBe(false);
  });
});
