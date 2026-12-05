// SINGLE SOURCE OF TRUTH for the development plan.
//
// Everything under plan/work-packages/, plan/BOARD.md, plan/PARITY.md and plan/manifest.json is
// GENERATED from this module by `node tools/plan/render.mjs`. Edit the modules in plan/manifest/,
// run `node tools/plan/validate.mjs`, then render. Only the integrator edits the manifest
// (see plan/PROTOCOL.md).

import { wave0 } from './manifest/wave-0-foundation.mjs';
import { wave1 } from './manifest/wave-1-kernel.mjs';
import { wave2 } from './manifest/wave-2-core.mjs';
import { wave3 } from './manifest/wave-3-components.mjs';
import { wave4 } from './manifest/wave-4-proof.mjs';
import { wave5 } from './manifest/wave-5-hardening.mjs';
import { wave6 } from './manifest/wave-6-beyond.mjs';

export { project, waves, milestones, sharedPaths, sizes } from './manifest/project.mjs';
export { features } from './manifest/features.mjs';

export const workPackages = [...wave0, ...wave1, ...wave2, ...wave3, ...wave4, ...wave5, ...wave6];
