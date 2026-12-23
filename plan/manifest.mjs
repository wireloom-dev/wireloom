// SINGLE SOURCE OF TRUTH for the development plan.
//
// Everything under plan/work-packages/, plan/stories/, plan/BOARD.md, plan/PARITY.md,
// plan/STORIES.md and plan/manifest.json is GENERATED from this module by
// `node tools/plan/render.mjs`. Edit the modules in plan/manifest/, run
// `node tools/plan/validate.mjs`, then render. Only the integrator edits the manifest
// (see plan/PROTOCOL.md).
//
// Three layers of the plan, each checked against the next:
//   features        what upstream offers and which Angular API replaces it   (plan/PARITY.md)
//   epics, stories  what a user of the library can do when the work is done  (plan/STORIES.md)
//   workPackages    who builds it, in which files, after what                (plan/BOARD.md)

import { wave0 } from './manifest/wave-0-foundation.mjs';
import { wave1 } from './manifest/wave-1-kernel.mjs';
import { wave2 } from './manifest/wave-2-runtime.mjs';
import { wave3 } from './manifest/wave-3-features.mjs';
import { wave4 } from './manifest/wave-4-components.mjs';
import { wave5 } from './manifest/wave-5-proof.mjs';
import { wave6 } from './manifest/wave-6-hardening.mjs';
import { wave7 } from './manifest/wave-7-beyond.mjs';

export { project, waves, milestones, sharedPaths, sizes } from './manifest/project.mjs';
export { features } from './manifest/features.mjs';
export { epics, personas, personaNotes, storyKinds } from './manifest/stories.mjs';

export const workPackages = [...wave0, ...wave1, ...wave2, ...wave3, ...wave4, ...wave5, ...wave6, ...wave7];
