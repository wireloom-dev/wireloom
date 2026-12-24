import type { Signal } from '@angular/core';

/** A value, or a signal of it. Inject functions accept both, so an id may change. */
export type MaybeSignal<T> = T | Signal<T>;

/** A value, or a promise of it. */
export type MaybePromise<T> = T | Promise<T>;

/** Ends a registration or a subscription. Calling it again has no effect. */
export type Unregister = () => void;

/** What a boolean input accepts: `<div wlFlow fitView>` and `[fitView]="true"`. */
export type BooleanInput = boolean | '' | 'true' | 'false' | null | undefined;

/** What a number input accepts: `minZoom="0.2"` and `[minZoom]="0.2"`. */
export type NumberInput = number | `${number}` | null | undefined;

/** A layer a template can be rendered in, whatever element it is declared in. */
export type PortalTarget = 'viewport-back' | 'viewport-front' | 'edge-labels' | 'root';

/** The two kinds of entity in a flow. */
export type EntityKind = 'node' | 'edge';
