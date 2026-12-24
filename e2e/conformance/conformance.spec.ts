import { expect, test, type Browser, type TestInfo } from '@playwright/test';
import { allScenarios } from './all-scenarios';
import { judge, type Entry, type Verdict } from './judge';
import { toRecording } from './recording';
import { reduce } from './reduce';
import { REFERENCE, reactFlowVersion, reactTrace } from './reference';
import { replay } from './replay';
import { attachments } from './report';
import type { Scenario } from './scenario';

const unclassified = ({ entries }: Verdict): Entry | undefined => entries.find(({ kind }) => kind === 'unclassified');

async function compareBoth(browser: Browser, origin: string, family: string, scenario: Scenario) {
  const trace = await reactTrace(browser, origin, family, scenario);
  return { trace, verdict: judge(trace, await replay(browser, origin, trace)) };
}

/** What goes wrong, in the shortest scenario that shows it. */
async function shrink(browser: Browser, origin: string, scenario: Scenario, id: string): Promise<Scenario> {
  return reduce(scenario, async (shorter) => {
    const { verdict } = await compareBoth(browser, origin, '', shorter);
    return verdict.entries.some((entry) => entry.id === id);
  });
}

const attach = (info: TestInfo, name: string, value: unknown): Promise<void> =>
  info.attach(name, { body: JSON.stringify(value, null, 1), contentType: 'application/json' });

test.describe.configure({ mode: 'parallel' });

for (const [family, scenarios] of Object.entries(allScenarios)) {
  test.describe(family, () => {
    for (const scenario of scenarios) {
      test(scenario.name, async ({ browser, baseURL }, info) => {
        const origin = baseURL ?? '';
        const { trace, verdict } = await compareBoth(browser, origin, family, scenario);
        await attach(info, attachments.verdict, verdict);
        if (REFERENCE === 'record')
          await attach(info, attachments.recording, { family, recording: toRecording(trace, reactFlowVersion()) });

        const fault = unclassified(verdict);
        if (fault && scenario.lenient && REFERENCE === 'live') {
          info.setTimeout(600_000);
          await attach(info, attachments.shortest, await shrink(browser, origin, scenario, fault.id));
        }
        expect(fault, 'A difference that is not in known.ts. Find out why it is there.').toBeUndefined();
      });
    }
  });
}
