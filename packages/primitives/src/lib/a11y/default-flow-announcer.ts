import { computed, inject, signal } from '@angular/core';
import { defaultAriaLabelConfig } from '@wireloom/kernel';
import { FlowAnnouncer, FlowOptions } from '../contracts';
import { FLOW_MESSAGES } from '../tokens';
import type { FlowMessages } from '../types';
import { injectExtensions } from '../utils/extensions';

/** The texts of the providers and the option, and the latest announcement. A live region shows it. */
export class DefaultFlowAnnouncer extends FlowAnnouncer {
  private readonly labels = inject(FlowOptions).get('ariaLabelConfig');
  private readonly provided = injectExtensions(FLOW_MESSAGES);
  private readonly said = signal('');

  override readonly messages = computed(() =>
    [...this.provided, this.labels()].reduce<FlowMessages>(
      (outer, nearer) => ({ ...outer, ...nearer }),
      defaultAriaLabelConfig,
    ),
  );
  override readonly message = this.said.asReadonly();

  override announce(text: string): void {
    // A region is read again only when its text changes. A space at the end is not spoken.
    this.said.update((before) => (before === text && text !== '' ? `${text}\u00a0` : text));
  }
}
