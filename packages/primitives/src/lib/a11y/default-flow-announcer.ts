import { computed, inject, signal } from '@angular/core';
import { defaultAriaLabelConfig } from '@wireloom/kernel';
import { FlowAnnouncer, FlowOptions } from '../contracts';
import { FLOW_MESSAGES } from '../tokens';
import type { FlowMessages } from '../types';
import { injectExtensions } from '../utils/extensions';
import { notImplemented } from '../utils/not-implemented';

/** Stub of WP-150: the texts, without announcements. */
export class DefaultFlowAnnouncer extends FlowAnnouncer {
  private readonly labels = inject(FlowOptions).get('ariaLabelConfig');
  private readonly provided = injectExtensions(FLOW_MESSAGES);

  override readonly messages = computed(() =>
    [...this.provided, this.labels()].reduce<FlowMessages>(
      (outer, nearer) => ({ ...outer, ...nearer }),
      defaultAriaLabelConfig,
    ),
  );
  override readonly message = signal('').asReadonly();

  override announce(): void {
    notImplemented('WP-150');
  }
}
