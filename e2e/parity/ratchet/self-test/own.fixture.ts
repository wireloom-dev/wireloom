// A stand-in for our own specs, for ratchet.spec.ts only.
import { expect, test } from '@playwright/test';

test('ours', () => {
  expect(process.env['SELF_TEST_BROKEN']).not.toBe('ours');
});
