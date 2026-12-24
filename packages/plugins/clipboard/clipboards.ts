import { Injectable, signal, type WritableSignal } from '@angular/core';
import type { FlowCommands } from '@wireloom/primitives';
import type { ClipboardContent, FlowClipboard } from './flow-clipboard';

/** What was copied last on this page. */
export interface Copied {
  /** The copy, with everything a text cannot say. Nobody changes it. */
  readonly content: ClipboardContent;
  /** What was written to the system clipboard. */
  readonly text: string | undefined;
  /** Whether the system clipboard took it. */
  readonly stored: Promise<boolean>;
  /** The clipboard of the flow it comes from. */
  readonly from: object;
}

/** What the clipboards of a page share. */
@Injectable({ providedIn: 'root' })
export class Clipboards {
  /** What was copied last, for the time when the system clipboard cannot be used. */
  readonly copied = signal<Copied | undefined>(undefined);

  private readonly byFlow = new WeakMap<FlowCommands, WritableSignal<FlowClipboard | undefined>>();

  /**
   * The clipboard of a flow, `undefined` while it has none. So `injectClipboard()` finds it from wherever
   * `injectFlow()` finds the flow.
   *
   * @param flow - the commands of the flow, which stand for it
   */
  of(flow: FlowCommands): WritableSignal<FlowClipboard | undefined> {
    let clipboard = this.byFlow.get(flow);
    if (!clipboard) {
      clipboard = signal<FlowClipboard | undefined>(undefined);
      this.byFlow.set(flow, clipboard);
    }
    return clipboard;
  }
}
