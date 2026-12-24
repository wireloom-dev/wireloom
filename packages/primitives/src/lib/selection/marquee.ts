import { DestroyRef, Injector, inject, untracked } from '@angular/core';
import { selectSession, type SelectedIds, type SelectState } from '@wireloom/kernel';
import {
  EdgesState,
  FlowClock,
  FlowEvents,
  FlowOptions,
  FlowTransactions,
  Keymap,
  SelectionState,
  SpatialService,
  ViewportState,
} from '../contracts';
import {
  gesturePriorities,
  type FlowGesture,
  type GestureClaim,
  type GestureSession,
  type PointerSample,
} from '../types';
import { AutoPan } from '../utils/auto-pan';

type Context = Parameters<typeof selectSession.start>[1];
type Step = NonNullable<ReturnType<typeof selectSession.start>>;

/** The flow, as a marquee sees it. */
class MarqueeFlow {
  readonly injector = inject(Injector);
  readonly destroyRef = inject(DestroyRef);
  readonly viewport = inject(ViewportState);
  readonly clock = inject(FlowClock);
  readonly transactions = inject(FlowTransactions);
  readonly events = inject(FlowEvents);
  readonly selection = inject(SelectionState);
  private readonly edges = inject(EdgesState);
  private readonly spatial = inject(SpatialService);
  private readonly selectionKey = inject(Keymap).isActive('selection');

  private readonly options = inject(FlowOptions);
  private readonly controlled = this.options.get('controlled');
  private readonly elementsSelectable = this.options.get('elementsSelectable');
  private readonly selectionMode = this.options.get('selectionMode');
  private readonly paneDragThreshold = this.options.get('paneDragThreshold');
  private readonly autoPanOnSelection = this.options.get('autoPanOnSelection');
  private readonly autoPanSpeed = this.options.get('autoPanSpeed');

  /** How many pixels a press moves before it draws. */
  threshold(): number {
    return untracked(() => (this.selectionKey() ? 0 : Math.max(0, this.paneDragThreshold())));
  }

  /**
   * The flow as it is now. The kernel gets it anew for every step.
   *
   * @param proposed - what the marquee has selected so far. A controlled flow shows it when the application
   *   has answered, which may be after the next step.
   */
  context(proposed?: SelectedIds): Context {
    return untracked(() => ({
      viewport: this.viewport.viewport(),
      geometry: {
        nodes: this.spatial.nodeIndex,
        connections: (nodeId) => this.edges.connections({ nodeId }),
        edge: (id) => this.edges.edge(id),
        selected:
          proposed && this.controlled()
            ? proposed
            : { nodeIds: this.selection.nodeIds(), edgeIds: this.selection.edgeIds() },
        size: this.viewport.size(),
      },
      options: {
        elementsSelectable: this.elementsSelectable(),
        selectionMode: this.selectionMode(),
        // The arbiter has waited for the threshold.
        paneDragThreshold: 0,
        selectionKeyPressed: this.selectionKey(),
        autoPanOnSelection: this.autoPanOnSelection(),
        autoPanSpeed: this.autoPanSpeed(),
      },
    }));
  }
}

/**
 * One marquee, from the threshold to the release. The kernel decides what is in it. This class gives it the
 * flow as it is, and carries out what it asks for, in one live transaction.
 */
class MarqueeDrawing implements GestureSession {
  private readonly live;
  private readonly autoPan;
  private readonly hadBox;

  constructor(
    private readonly flow: MarqueeFlow,
    private state: SelectState,
    private last: PointerSample,
  ) {
    this.live = flow.transactions.begin({ origin: 'user', gesture: 'marquee' });
    this.hadBox = untracked(flow.selection.boxActive);
    this.autoPan = new AutoPan(flow, (viewportDelta) => {
      const time = flow.clock.now();
      this.apply(selectSession.tick(this.state, { time, viewportDelta }, this.context()));
    });
  }

  move(sample: PointerSample): void {
    this.autoPan.catchUp();
    this.last = sample;
    this.apply(selectSession.move(this.state, sample, this.context()));
  }

  end(sample: PointerSample): void {
    this.autoPan.catchUp();
    this.last = sample;
    this.finish(selectSession.end(this.state, sample, this.context()), () => this.live.commit());
  }

  cancel(): void {
    // A flow ends its gestures before it goes. One that is gone has nothing left to restore.
    if (this.flow.destroyRef.destroyed) return;
    this.finish(selectSession.cancel(this.state, this.context()), () => {
      this.live.rollback();
    });
  }

  private context(): Context {
    return this.flow.context(this.state.marquee?.selection);
  }

  /** Carries out what the session asks for, in order. A handler it tells may end the marquee. */
  private apply({ state, effects }: Step): void {
    const { events, selection } = this.flow;
    this.state = state;
    selection.setRect(state.marquee?.rect ?? null);
    for (const effect of effects) {
      if (this.state !== state) return;
      if (effect.type === 'changes') {
        this.live.update({ nodeChanges: effect.nodeChanges, edgeChanges: effect.edgeChanges });
      } else if (effect.type === 'autoPan') this.autoPan.pan(effect.velocity);
      else {
        selection.setBoxActive(false);
        events.emit(effect.name, this.last.event);
      }
    }
  }

  private finish({ state, effects }: Step, close: () => void): void {
    const { events, selection } = this.flow;
    this.state = state;
    this.autoPan.stop();
    // Before the event, whose handler may read or save the flow.
    close();
    selection.setRect(null);
    for (const effect of effects) {
      if (effect.type !== 'event' || effect.name !== 'selectionEnd') continue;
      selection.setBoxActive(state.status === 'cancelled' ? this.hadBox : effect.detail.nodeIds.length > 0);
      events.emit(effect.name, this.last.event);
    }
  }
}

/** Draws a rectangle that selects what is in it. When it may is declared in the rules of the input. */
export class Marquee implements FlowGesture {
  readonly name = 'marquee';
  readonly priority = gesturePriorities.marquee;
  readonly alongside = ['wheel-zoom', 'wheel-pan'];
  private readonly flow = new MarqueeFlow();

  recognize(sample: PointerSample): GestureClaim | null {
    const { flow } = this;
    const step = selectSession.start({ sample }, flow.context());
    // Without a drag it is a click, which the pipeline reports for the part that was hit.
    return (
      step && {
        threshold: { distance: flow.threshold() },
        start: (crossed) => new MarqueeDrawing(flow, step.state, crossed),
      }
    );
  }
}
