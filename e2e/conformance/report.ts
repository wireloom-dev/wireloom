import { known } from './known';
import type { Entry, Verdict } from './judge';
import type { Scenario } from './scenario';

/** What a test attaches for the reporter. */
export const attachments = { verdict: 'verdict', recording: 'recording', shortest: 'shortest scenario' } as const;

/** What the suite writes when it is through. */
export interface Report {
  /** What the library was compared with. */
  readonly reference: string;
  /** Whether every scenario ran, so an entry that explained nothing is out of date. */
  readonly complete: boolean;
  readonly verdicts: readonly Verdict[];
  /** The shortest form of a generated scenario that shows something unclassified, by the name of the scenario. */
  readonly shortest: Readonly<Record<string, Scenario>>;
  /** Entries of the register that no scenario needs any more. */
  readonly stale: readonly string[];
}

export function makeReport(
  reference: string,
  complete: boolean,
  verdicts: readonly Verdict[],
  shortest: Report['shortest'] = {},
): Report {
  const used = new Set(verdicts.flatMap(({ entries }) => entries.map(({ id }) => id)));
  const stale = complete ? known.flatMap(({ id }) => (used.has(id) ? [] : [id])) : [];
  return { reference, complete, verdicts, shortest, stale };
}

const order = { unclassified: 0, difference: 1, deviation: 2 } as const;

export function toMarkdown({ reference, complete, verdicts, shortest, stale }: Report): string {
  const all = verdicts.flatMap(({ scenario, entries }) => entries.map((entry) => ({ scenario, entry })));
  const kinds = (['unclassified', 'difference', 'deviation'] as const).map((kind) => [
    kind,
    new Set(all.flatMap(({ entry }) => (entry.kind === kind ? [entry.id] : []))).size,
  ]);
  const reasons = [...new Map(all.map(({ entry }) => [entry.id, entry])).values()].sort(
    (a, b) => order[a.kind] - order[b.kind] || a.id.localeCompare(b.id),
  );
  const equal = verdicts.filter(({ entries }) => entries.length === 0).map(({ scenario }) => scenario);
  return [
    '# Conformance with React Flow',
    '',
    `${String(verdicts.length)} scenarios${complete ? '' : ', a part of the suite'}, compared with ${reference}. ` +
      `${String(equal.length)} are equal in every value and event. Reasons for the others: ` +
      `${kinds.map(([kind, count]) => `${String(count)} ${String(kind)}`).join(', ')}.`,
    '',
    '- **unclassified**: nobody has looked at it. The suite fails.',
    '- **difference**: a fault, filed.',
    '- **deviation**: deliberate, and recorded in a decision.',
    ...(stale.length > 0 ? ['', `Out of date in \`known.ts\`, because nothing shows them: ${stale.join(', ')}.`] : []),
    '',
    '## Reasons',
    '',
    '| Reason | Kind | Scenarios | Recorded in | What |',
    '|---|---|---|---|---|',
    ...reasons.map(({ id, kind, source, what }) => {
      const count = all.filter(({ entry }) => entry.id === id).length;
      return `| ${cell(id)} | ${kind} | ${String(count)} | ${cell(source)} | ${cell(what)} |`;
    }),
    '',
    '## Scenarios',
    '',
    'The first frame that differs for each reason, with what led to it.',
    '',
    ...verdicts
      .filter(({ entries }) => entries.length > 0)
      .flatMap((verdict) => describe(verdict, shortest[verdict.scenario])),
    '## Equal',
    '',
    ...equal.map((name) => `- ${name}`),
    '',
  ].join('\n');
}

function describe({ scenario, frames, compared, entries }: Verdict, shortest: Scenario | undefined): string[] {
  const part = compared < frames ? `, compared up to frame ${String(compared - 1)} of ${String(frames - 1)}` : '';
  return [
    `### ${scenario}`,
    '',
    `${String(frames - 1)} inputs${part}.`,
    '',
    '| Frame | After | Value | React Flow | Here | Kind | Reason |',
    '|---|---|---|---|---|---|---|',
    ...entries.map(row),
    '',
    ...(shortest ? ['The shortest scenario that shows it:', '', '```json', JSON.stringify(shortest), '```', ''] : []),
  ];
}

const row = ({ first, kind, id, count }: Entry): string =>
  `| ${[
    String(first.frame),
    first.input ? cell(short(first.input)) : 'the start',
    `${cell(first.path)}${count > 1 ? ` and ${String(count - 1)} more` : ''}`,
    cell(short(first.react)),
    cell(short(first.ours)),
    kind,
    cell(id),
  ].join(' | ')} |`;

const LONGEST = 160;

function short(value: unknown): string {
  const text = value === undefined ? 'nothing' : JSON.stringify(value);
  return text.length > LONGEST ? `${text.slice(0, LONGEST)}…` : text;
}

const cell = (text: string): string => text.replaceAll('|', '\\|').replaceAll('\n', ' ');
