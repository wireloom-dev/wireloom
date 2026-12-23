// The three page configurations `pane.spec.ts` visits, with the values of the upstream files in
// examples/react/src/generic-tests/pane at the pinned commit.
export interface FlowConfig {
  readonly fitView?: boolean;
  readonly viewport?: { x: number; y: number; zoom: number };
  /** `true`: the primary button. Otherwise the listed mouse buttons. */
  readonly panOnDrag: true | readonly number[];
  readonly zoomOnScroll: boolean;
  readonly panOnScroll: boolean;
  readonly selectionOnDrag: boolean;
  readonly autoPan: boolean;
  readonly controlPans: boolean;
}

const general: FlowConfig = {
  fitView: true,
  panOnDrag: true,
  zoomOnScroll: true,
  panOnScroll: false,
  selectionOnDrag: false,
  autoPan: true,
  controlPans: false,
};

export const CONFIGS: Readonly<Record<string, FlowConfig>> = {
  general,
  'non-defaults': {
    ...general,
    fitView: false,
    viewport: { x: 1.23, y: 9.87, zoom: 1.234 },
    panOnDrag: [1, 2],
    panOnScroll: true,
    selectionOnDrag: true,
    autoPan: false,
  },
  'activation-keys': { ...general, panOnDrag: [1], zoomOnScroll: false, controlPans: true },
};
