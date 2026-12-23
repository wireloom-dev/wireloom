// The requirement layer of the plan: epics and user stories.
//
// A work package says who builds what, in which files. A story says what somebody can do when the
// work is done, and how we will know. Every story belongs to exactly one work package and every
// work package has at least one story (`plan:validate` checks both), so "done" for a work package
// means "its stories are met, with evidence in the report".
//
// One file per epic in plan/manifest/stories/. A story is a plain object:
//
//   {
//     id: 'US-111-02',            // US-<work package number>-<sequence>; the work package is derived from it
//     kind: 'parity',             // one of storyKinds
//     as: 'end-user',             // one of personas
//     title: 'Drag a selection as one',
//     want: 'to drag any node of a multi-selection and have the whole selection follow',   // reads after "I want"
//     so: 'I can rearrange a group without re-selecting it',                               // reads after "so that"
//     acceptance: ['...', '...'], // observable, testable statements; at least one
//     parity: 'nodes.spec.ts › Nodes › dragging › dragging one node of a selection moves the whole selection',  // optional upstream test
//     notes: '...',               // optional: an upstream quirk, a deviation, a pointer to an ADR
//   }
//
// Names used in stories (directives, functions, contracts, commands) come from
// docs/architecture/glossary.md. A story never invents public API.

import { epic as foundation } from './stories/foundation.mjs';
import { epic as engineKernel } from './stories/engine-kernel.mjs';
import { epic as interactionSessions } from './stories/interaction-sessions.mjs';
import { epic as flowRuntime } from './stories/flow-runtime.mjs';
import { epic as commandsKeys } from './stories/commands-and-keys.mjs';
import { epic as entityState } from './stories/entity-state.mjs';
import { epic as inputGestures } from './stories/input-and-gestures.mjs';
import { epic as timeSpace } from './stories/clock-measurement-spatial.mjs';
import { epic as viewport } from './stories/viewport.mjs';
import { epic as nodes } from './stories/nodes.mjs';
import { epic as dragging } from './stories/dragging.mjs';
import { epic as edges } from './stories/edges.mjs';
import { epic as connections } from './stories/handles-and-connections.mjs';
import { epic as selection } from './stories/selection.mjs';
import { epic as keyboardA11y } from './stories/keyboard-and-accessibility.mjs';
import { epic as compositionApi } from './stories/composition-api.mjs';
import { epic as declarative } from './stories/declarative-authoring.mjs';
import { epic as agents } from './stories/agents.mjs';
import { epic as shellTheming } from './stories/shell-portals-theming.mjs';
import { epic as components } from './stories/additional-components.mjs';
import { epic as ssr } from './stories/server-rendering.mjs';
import { epic as testingSupport } from './stories/testing-support.mjs';
import { epic as parityProof } from './stories/parity-proof.mjs';
import { epic as performance } from './stories/performance.mjs';
import { epic as docsExamples } from './stories/docs-examples-schematics.mjs';
import { epic as release } from './stories/release.mjs';
import { epic as editingPlugins } from './stories/editing-plugins.mjs';
import { epic as layoutRouting } from './stories/layout-and-routing.mjs';
import { epic as dataIntegration } from './stories/data-and-integration.mjs';
import { epic as renderingCompute } from './stories/rendering-and-compute.mjs';

/** Who a story is for. The value is how the persona reads in a sentence. */
export const personas = {
  'end-user': 'an end user',
  'keyboard-user': 'a keyboard user',
  'app-developer': 'an application developer',
  'extension-author': 'an extension author',
  agent: 'an AI agent',
  maintainer: 'a maintainer',
};

export const personaNotes = {
  'end-user': 'Uses an application built with the library: edits a diagram with a mouse, a finger or a pen.',
  'keyboard-user': 'An end user who works with the keyboard or with assistive technology.',
  'app-developer': 'An Angular developer who builds an application with the library.',
  'extension-author': 'Adds behaviour from outside the library: a plugin, a design system, a platform team.',
  agent: 'Software that acts for a person through tools instead of a pointer or a keyboard: the agent of the browser, the copilot of an application. See docs/adr/0017-agent-tools.md.',
  maintainer: 'Develops, tests and releases the library itself.',
};

/** What kind of promise a story makes. */
export const storyKinds = {
  parity: 'Behaviour xyflow has. Done means it matches upstream at the pin.',
  angular: 'The Angular-native shape of a capability: signals, directives, dependency injection, server rendering.',
  system: 'A property of the design that users feel indirectly: cost, isolation, determinism, a seam.',
  beyond: 'Something xyflow does not offer.',
};

const ordered = [
  foundation,
  engineKernel,
  interactionSessions,
  flowRuntime,
  commandsKeys,
  entityState,
  inputGestures,
  timeSpace,
  viewport,
  nodes,
  dragging,
  edges,
  connections,
  selection,
  keyboardA11y,
  compositionApi,
  declarative,
  agents,
  shellTheming,
  components,
  ssr,
  testingSupport,
  parityProof,
  performance,
  docsExamples,
  release,
  editingPlugins,
  layoutRouting,
  dataIntegration,
  renderingCompute,
];

/** `US-111-02` -> `WP-111`. A story id that does not have this shape keeps `wp: null` and fails validation. */
const workPackageOf = (storyId) => {
  const match = /^US-(\d{3})-\d{2}$/.exec(storyId ?? '');
  return match ? `WP-${match[1]}` : null;
};

export const epics = ordered.map((epic, index) => ({
  ...epic,
  id: `E${String(index + 1).padStart(2, '0')}`,
  // `parity` may be written as one reference or as a list; it is always a list from here on.
  stories: epic.stories.map((story) => ({ ...story, parity: [story.parity ?? []].flat(), wp: workPackageOf(story.id), epic: epic.slug })),
}));
