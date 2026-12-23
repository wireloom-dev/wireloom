#!/usr/bin/env node
// Holds the recorded upstream surface against the parity matrix: every flow prop, component prop and
// instance member of every upstream package needs a row in plan/manifest/features.mjs.
//
//   node tools/upstream/parity.mjs
//
// How a row names things (its `upstream` text):
//   flow-props, flow-extras        `onNodeClick`, `svelte: onbeforeconnect`, `vue: a / b`, `vue: miniMapNode* events`
//   instance, instance-extras      `getNodes`, `vue: removeNodes / removeEdges`
//   component-props                `MiniMap: nodeColor, maskColor`, `svelte: ViewportPortal: target`
// A `svelte:` or `vue:` row counts for that package only. Names compare without case and punctuation,
// so `onnodeclick` is `onNodeClick`, and an event `nodeClick` of Vue is `onNodeClick`. What Svelte or
// Vue call by another word is in spelling.json.
import { readFileSync } from 'node:fs';

const SPELLING = JSON.parse(readFileSync(new URL('spelling.json', import.meta.url), 'utf8'));

// Every Angular element has these without the library doing anything. `id` counts only for the flow:
// on a handle or an edge it is data.
const NATIVE = ['children', 'class', 'className', 'style'];
const NATIVE_ON_FLOW = [...NATIVE, 'id'];

const normal = (name) => name.toLowerCase().replace(/[^a-z0-9*]/g, '');

/** `{ only, scope, names }` of the `upstream` text of a row; `only` is the package it is about. */
function parseRow(text, scoped) {
  const [, framework, rest] = /^(?:(react|svelte|vue): )?([\s\S]*)$/.exec(text);
  const colon = scoped ? rest.indexOf(': ') : -1;
  const list = (part) => part.split(/[,/]/).map((item) => item.trim());
  const names = list(rest.slice(colon < 0 ? 0 : colon + 2).replace(/\([^)]*\)/g, ''))
    .map((item) => /^(?:v-model:)?([\w*-]+)/.exec(item)?.[1])
    .filter(Boolean)
    .map(normal);
  return { only: framework && `@xyflow/${framework}`, scope: colon < 0 ? [] : list(rest.slice(0, colon)), names };
}

const matches = (pattern, name) =>
  pattern.endsWith('*') ? name.startsWith(pattern.slice(0, -1)) : pattern.replace('*', '') === name;

/** What `features` does not list, as `{ package, where, name }`. `where` is a component or `instance`. */
export function findUnlisted(api, features) {
  const rowsOf = (...ids) =>
    features
      .filter((group) => ids.includes(group.id))
      .flatMap((group) => group.rows.map((row) => parseRow(row.upstream, group.id === 'component-props')));
  const flowRows = rowsOf('flow-props', 'flow-extras');
  const instanceRows = rowsOf('instance', 'instance-extras');
  const componentRows = rowsOf('component-props');

  const unlisted = [];
  for (const [packageName, { flow, components, instance }] of Object.entries(api)) {
    if (!flow) continue;
    const listed = (rows, spellings, component) =>
      rows.some(
        ({ only, scope, names }) =>
          (!only || only === packageName) &&
          (!component || scope.includes(component)) &&
          names.some((name) => spellings.some((spelling) => matches(name, spelling))),
      );
    const check = (where, name, test, { event = false, native = [] } = {}) => {
      if (native.includes(name)) return;
      const full = event ? `on${name[0].toUpperCase()}${name.slice(1)}` : name;
      const spellings = [name, full, SPELLING[packageName]?.[full]].filter(Boolean).map(normal);
      if (!test(spellings)) unlisted.push({ package: packageName, where, name });
    };
    const surface = (where, { props, events = [] }, test, native) => {
      for (const name of props) check(where, name, test, { native });
      for (const name of events) check(where, name, test, { event: true, native });
    };

    surface(flow.component, flow, (names) => listed(flowRows, names), NATIVE_ON_FLOW);
    for (const [name, component] of Object.entries(components)) {
      // A provider takes flow props and hands them to the store.
      const provider = name.endsWith('FlowProvider');
      const test = (names) => listed(componentRows, names, name) || (provider && listed(flowRows, names));
      surface(name, component, test, provider ? NATIVE_ON_FLOW : NATIVE);
    }
    for (const name of Object.keys(instance)) {
      // The instance of Vue Flow has every event of the flow as a method, e.g. `onNodeClick(handler)`.
      const hook = /^on[A-Z]/.test(name);
      const event = (names) => hook && listed(flowRows, [...names, normal(name.slice(2))]);
      check('instance', name, (names) => listed(instanceRows, names) || event(names));
    }
  }
  return unlisted;
}

/** The result of `findUnlisted` as lines, one per component or instance. */
export function describeUnlisted(unlisted) {
  const lines = new Map();
  for (const { package: packageName, where, name } of unlisted) {
    const key = `${packageName} ${where}`;
    lines.set(key, [...(lines.get(key) ?? []), name]);
  }
  return [...lines].map(([key, names]) => `${key}: ${names.join(', ')}`);
}

if (import.meta.filename === process.argv[1]) {
  const { features } = await import('../../plan/manifest.mjs');
  const record = JSON.parse(readFileSync(new URL('../../upstream/api.json', import.meta.url), 'utf8'));
  const unlisted = findUnlisted(record.packages, features);
  if (unlisted.length > 0) {
    console.error(describeUnlisted(unlisted).join('\n'));
    console.error(`upstream parity: plan/manifest/features.mjs does not list ${unlisted.length} names.`);
    process.exitCode = 1;
  } else {
    console.log('upstream parity: every flow prop, component prop and instance member is in the plan.');
  }
}
