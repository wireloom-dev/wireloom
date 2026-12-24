import type { FullConfig, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { wholeSuite } from './all-scenarios';
import type { Verdict } from './judge';
import type { Recording } from './recording';
import { FIXTURES, REFERENCE, fileOf, reactFlowVersion } from './reference';
import { attachments, makeReport, toMarkdown } from './report';
import type { Scenario } from './scenario';

const DIRECTORY = join(import.meta.dirname, '../../dist/conformance-report');

/** Collects what every scenario attached and writes the report, and the recordings when they are asked for. */
export default class ConformanceReporter implements Reporter {
  private readonly verdicts = new Map<string, Verdict>();
  private readonly recordings = new Map<string, Recording[]>();
  private readonly shortest = new Map<string, Scenario>();
  private names: string[] = [];

  onBegin(_config: FullConfig, suite: Suite): void {
    const isScenario = ({ location }: TestCase): boolean => location.file.endsWith('conformance.spec.ts');
    this.names = suite
      .allTests()
      .filter(isScenario)
      .map(({ title }) => title);
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    for (const { name, body } of result.attachments) {
      if (!body) continue;
      if (name === attachments.verdict) this.verdicts.set(test.title, JSON.parse(body.toString()) as Verdict);
      if (name === attachments.shortest) this.shortest.set(test.title, JSON.parse(body.toString()) as Scenario);
      if (name === attachments.recording) {
        const { family, recording } = JSON.parse(body.toString()) as { family: string; recording: Recording };
        this.recordings.set(family, [...(this.recordings.get(family) ?? []), recording]);
      }
    }
  }

  // eslint-disable-next-line @typescript-eslint/require-await -- the interface wants a promise for a status
  async onEnd(): Promise<{ status: 'failed' } | undefined> {
    if (this.names.length === 0) return undefined;
    // In the order of the files, whichever worker was the first.
    const verdicts = this.names.flatMap((name) => this.verdicts.get(name) ?? []);
    const isComplete = verdicts.length === wholeSuite;
    const reference = `${reactFlowVersion()}${REFERENCE === 'recorded' ? ', recorded' : ''}`;
    const report = makeReport(reference, isComplete, verdicts, Object.fromEntries(this.shortest));
    mkdirSync(DIRECTORY, { recursive: true });
    writeFileSync(join(DIRECTORY, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(join(DIRECTORY, 'report.md'), toMarkdown(report));
    console.log(`\n  The report is in ${join(DIRECTORY, 'report.md')}`);
    if (REFERENCE === 'record' && isComplete) this.writeRecordings();
    if (report.stale.length === 0) return undefined;
    console.error(`\n  Out of date in known.ts, because nothing shows them: ${report.stale.join(', ')}.`);
    return { status: 'failed' };
  }

  private writeRecordings(): void {
    mkdirSync(FIXTURES, { recursive: true });
    for (const [family, recordings] of this.recordings) {
      const lines = this.names.flatMap((name) => recordings.find(({ scenario }) => scenario.name === name) ?? []);
      writeFileSync(fileOf(family), lines.map((line) => `${JSON.stringify(line)}\n`).join(''));
    }
  }
}
