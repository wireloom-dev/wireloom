import {
  DestroyRef,
  Directive,
  ErrorHandler,
  afterRenderEffect,
  booleanAttribute,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { injectFlowEvent, injectFlowRuntime } from '@wireloom/primitives';
import type { Doc, Map as YMap } from 'yjs';
import type { CollabAwareness } from './awareness';
import { Collabs } from './collabs';
import { FlowBinding } from './flow-binding';
import type { CollabParticipant, CollabUser, FlowCollab } from './flow-collab';
import { sendPresence } from './own-presence';
import { Participants } from './participants';

/** Where a diagram is in a document when nobody says it. */
const mapName = 'wireloom';

/**
 * Lets several people edit the flow it is on at the same time, through a Yjs document. It works with every Yjs
 * provider and knows none: the application connects the document.
 *
 * Inside `<wl-flow-provider>`, put it on the provider.
 *
 * @example
 * ```html
 * <wire-loom [wlCollab]="doc" [collabAwareness]="provider.awareness" [collabUser]="{ name: 'Ada' }" [(nodes)]="nodes">
 *   <wl-collab-presence />
 * </wire-loom>
 * ```
 */
@Directive({
  selector: 'wire-loom[wlCollab], [wlFlow][wlCollab], wl-flow-provider[wlCollab]',
  exportAs: 'wlCollab',
})
export class WlCollab implements FlowCollab {
  /**
   * The document, or a map in it when it has several diagrams or something else besides. In a document the diagram is
   * in the map `wireloom`. With `undefined` the flow is alone, for example until the provider has loaded.
   */
  readonly wlCollab = input.required<Doc | YMap<unknown> | undefined>();
  /**
   * Whether a document nobody has used yet gets the nodes and edges of the flow. Without it the flow is empty then. A
   * document that is in use always replaces what is in the flow.
   *
   * @default true
   */
  readonly collabSeed = input(true, { transform: booleanAttribute });
  /** Where to say who is here and to hear who else is: the `awareness` of your provider. */
  readonly collabAwareness = input<CollabAwareness>();
  /** Who is here, for the others. */
  readonly collabUser = input<CollabUser>();

  private readonly others = signal<readonly CollabParticipant[]>([]);
  /** The same as the input, in a browser and after the first render. */
  private readonly awareness = signal<CollabAwareness | undefined>(undefined);
  private binding: FlowBinding | undefined;

  /** Everybody else who is there now. */
  readonly participants = this.others.asReadonly();

  constructor() {
    const runtime = injectFlowRuntime();
    const errors = inject(ErrorHandler);
    const registered = inject(Collabs).of(runtime.commands);
    registered.set(this);

    injectFlowEvent('transactionFrame', (step) => {
      this.binding?.hear(step, true);
    });
    injectFlowEvent('transaction', (transaction) => {
      this.binding?.hear(transaction, false);
    });
    const endPresence = sendPresence(this.awareness, this.collabUser);

    // Runs in the browser only, and after the page has been hydrated with what the server has shown.
    afterRenderEffect(() => {
      const target = this.wlCollab();
      untracked(() => {
        this.binding?.stop();
        this.binding = undefined;
        if (!target) return;
        const map = 'getMap' in target ? target.getMap<unknown>(mapName) : target;
        this.binding = new FlowBinding(map, runtime, (error) => {
          errors.handleError(error);
        });
        this.binding.start(this.collabSeed());
      });
    });
    afterRenderEffect(() => {
      this.awareness.set(this.collabAwareness());
    });
    effect((onCleanup) => {
      const awareness = this.awareness();
      if (!awareness) return;
      const participants = new Participants();
      const read = (): void => {
        this.others.set(participants.read(awareness));
      };
      untracked(read);
      awareness.on('change', read);
      onCleanup(() => {
        awareness.off('change', read);
        this.others.set([]);
      });
    });

    inject(DestroyRef).onDestroy(() => {
      this.binding?.stop();
      this.binding = undefined;
      endPresence();
      registered.update((current) => (current === this ? undefined : current));
    });
  }

  /** Shares changes the flow does not know about, such as what the application has written to its own arrays. */
  publish(): void {
    untracked(() => {
      this.binding?.publish();
    });
  }
}
