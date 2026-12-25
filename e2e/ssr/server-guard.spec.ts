// What a render must leave alone. The fixture writes down who breaks a rule and sends it in a header, see
// apps/ssr-fixture/src/app/server-guard.ts.
import { expect, test, type APIRequestContext } from '@playwright/test';
import { DEFERRED_PAGES, EXAMPLES, PAGES } from './pages';
import { developmentUrl } from './playwright.config';

/**
 * `lib0`, which Yjs is made of, finds out while its modules load whether it is in a browser (`typeof window`), and has
 * nothing to do on a server. Only that: whatever one of its functions does later is a finding.
 */
const LOADS_LIB0 = / at <anonymous> \(.*[\\/]node_modules[\\/]lib0[\\/]/;

/** What a render did that it must not, without what Angular does itself and how a library of others starts. */
async function violations(request: APIRequestContext, name: string): Promise<string[]> {
  const response = await request.get(`${developmentUrl}/${name}`);
  expect(response.ok()).toBe(true);
  const found = JSON.parse(decodeURIComponent(response.headers()['x-violations'] ?? '')) as string[];
  return found
    .filter((one) => !/[\\/]node_modules[\\/].*@angular/.test(one) && !LOADS_LIB0.test(one))
    .map((one) => one.replace(/ \(.*/, ''));
}

for (const name of [...PAGES, ...DEFERRED_PAGES]) {
  test(`/${name}: reads no browser global, schedules nothing, attaches nothing`, async ({ request }) => {
    expect(await violations(request, name)).toEqual([]);
  });
}

for (const name of EXAMPLES) {
  test(`/${name}: reads no browser global, schedules nothing, attaches nothing`, async ({ request }) => {
    expect(await violations(request, name)).toEqual([]);
  });
}

for (const [name, what] of [
  ['window', 'window'],
  ['observer', 'ResizeObserver'],
  ['frame', 'clock.frame()'],
  ['timeout', 'clock.timeout()'],
  ['listener', 'input.attach()'],
] as const) {
  test(`a component that is guilty of ${what} is caught`, async ({ request }) => {
    const found = await violations(request, `guilty/${name}`);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(new RegExp(`^${what.replace(/[().]/g, '\\$&')} at .*Culprit`));
  });
}
