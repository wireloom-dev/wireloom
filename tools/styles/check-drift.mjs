#!/usr/bin/env node
// Compares the forked stylesheets of the kit with the pinned upstream ones: cascade layers,
// keyframes, selectors, custom property names and the values custom properties are declared with.
// Other declarations are free to differ, because the fork is maintained by hand.
//
//   node tools/styles/check-drift.mjs                     against @xyflow/react as tools/oracle pins it
//   node tools/styles/check-drift.mjs --upstream <dir>    against the three files in <dir>, built
//                                                         (`dist`) or sources (`src/styles`)
//   node tools/styles/check-drift.mjs --fork <dir>        another fork than packages/core/styles
//
// Exit code: 0 no differences, 1 differences (one per line), 2 upstream or fork cannot be read.
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readStylesheet } from './css.mjs';

export const FILES = ['style.css', 'base.css', 'xy-theme.css'];

/** Selectors of the kit that upstream's React stylesheets do not have, on purpose. */
const OWN = [
  '.angular-flow__edge-label',
  // Inline styles upstream.
  ".angular-flow [wlPortalOutlet='root']",
  '.angular-flow [wlKitDescriptions]',
  '.angular-flow [wlKitDescriptions] > [aria-live]',
  // base.css has no look for a node that can be selected.
  '.angular-flow__node.selectable:focus-visible',
  '.angular-flow__minimap-svg:focus-visible',
  '@media (prefers-contrast: more) .angular-flow',
  '@media (prefers-reduced-motion: reduce) .angular-flow__edge.animated path',
  '@media (prefers-reduced-motion: reduce) .angular-flow__connection .animated',
  '.angular-flow__controls.vertical wl-control-button:not(:last-child) > .angular-flow__controls-button',
  '.angular-flow__controls.horizontal wl-control-button:not(:last-child) > .angular-flow__controls-button',
];
/** What upstream has and the kit leaves out, on purpose: there is no attribution (docs/adr/0033, row 66). */
const LEFT_OUT = [
  /^selector \S+ \S+ \.angular-flow__attribution( a)?$/,
  /^custom property --xy-attribution-background-color(-default)?$/,
  /^value .* \{ --xy-attribution-background-color-default:/,
];
/** Default colours of the kit that are not upstream's, on purpose (docs/adr/0033, row 74). */
const OWN_VALUES = ['--xy-edge-stroke-selected-default'];
const isOwn = (fact) =>
  OWN.some((selector) => fact.startsWith('selector ') && fact.endsWith(` ${selector}`)) ||
  // The values inside a selector that is ours are ours as well.
  OWN.some(
    (selector) => fact.startsWith('value ') && selector.startsWith('@media') && fact.includes(` ${selector} {`),
  ) ||
  OWN_VALUES.some((name) => fact.startsWith('value ') && fact.includes(`{ ${name}:`));

const root = fileURLToPath(new URL('../../', import.meta.url));
export const FORK = join(root, 'packages/core/styles');

export function pinnedUpstream() {
  const require = createRequire(join(root, 'tools/oracle/package.json'));
  return dirname(require.resolve('@xyflow/react/dist/style.css'));
}

const rename = (text) => text.replace(/(?<![\w-])(?:react|svelte|vue|xy)-flow(?![a-z0-9])/g, 'angular-flow');

/** Everything a stylesheet must have a counterpart for, as readable lines. */
export function facts(file) {
  const { layers, keyframes, rules } = readStylesheet(file);
  const found = new Set();
  const values = new Map();
  for (const layer of layers) found.add(`layer ${layer}`);
  for (const name of keyframes) found.add(`keyframes ${name}`);
  for (const { context, selector, declarations } of rules) {
    const where = rename([context, selector].filter(Boolean).join(' '));
    found.add(`selector ${where}`);
    for (const [property, value] of declarations) {
      for (const [name] of `${property} ${value}`.matchAll(/--[\w-]+/g)) found.add(`custom property ${name}`);
      // The later declaration of a rule wins, so only that one has to match.
      if (property.startsWith('--')) values.set(`value ${where} { ${property}:`, rename(value));
    }
  }
  for (const [key, value] of values) found.add(`${key} ${value} }`);
  return found;
}

/** `[{ file, kind: 'missing' | 'added', fact }]`, empty when the fork matches upstream. */
export function checkDrift({ upstream = pinnedUpstream(), fork = FORK } = {}) {
  return FILES.flatMap((file) => {
    const theirs = facts(join(upstream, file));
    const ours = facts(join(fork, file));
    return [
      ...[...theirs]
        .filter((fact) => !ours.has(fact) && !isOwn(fact) && !LEFT_OUT.some((left) => left.test(fact)))
        .map((fact) => ({ file, kind: 'missing', fact })),
      ...[...ours].filter((fact) => !theirs.has(fact) && !isOwn(fact)).map((fact) => ({ file, kind: 'added', fact })),
    ];
  });
}

if (import.meta.filename === process.argv[1]) {
  const option = (name) => {
    const at = process.argv.indexOf(name);
    return at < 0 ? undefined : resolve(process.argv[at + 1] ?? '');
  };
  let differences;
  try {
    differences = checkDrift({ upstream: option('--upstream'), fork: option('--fork') });
  } catch (error) {
    console.error(`styles drift: ${error.message}`);
    process.exit(2);
  }
  for (const { file, kind, fact } of differences) console.log(`${file}: ${kind} in the fork: ${fact}`);
  console.log(`styles drift: ${differences.length} difference(s).`);
  process.exitCode = differences.length > 0 ? 1 : 0;
}
