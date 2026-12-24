import type { Scenario } from '../scenario';
import { connect } from './connect';
import { drag } from './drag';
import { keyboard } from './keyboard';
import { methods } from './methods';
import { reconnect } from './reconnect';
import { resize } from './resize';
import { marquee, selection } from './selection';
import { fitView, minimap, viewport } from './viewport';

/** The scenarios somebody wrote, one list for each family. */
export const families = {
  drag,
  resize,
  connect,
  reconnect,
  marquee,
  selection,
  keyboard,
  viewport,
  'fit view': fitView,
  minimap,
  methods,
} satisfies Readonly<Record<string, readonly Scenario[]>>;
