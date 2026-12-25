/** The names of all tokens, as a message about a missing provider shows them. */
async function namesOfTokens(ngDevMode: boolean | undefined): Promise<string[]> {
  vi.resetModules();
  vi.stubGlobal('ngDevMode', ngDevMode);
  const modules = await Promise.all([import('./context'), import('./extension-points'), import('./services')]);
  return modules.flatMap((module) => Object.values(module).map((token) => String(token)));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('the names of the tokens', () => {
  it.each([true, undefined])('are there for the messages of a development build (ngDevMode %s)', async (ngDevMode) => {
    const names = await namesOfTokens(ngDevMode);
    expect(names.length).toBeGreaterThan(20);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^InjectionToken wireloom \w/);
  });

  it('are left out of production', async () => {
    expect(new Set(await namesOfTokens(false))).toEqual(new Set(['InjectionToken ']));
  });
});
