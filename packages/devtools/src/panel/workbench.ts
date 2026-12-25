import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  TemplateRef,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { injectFlowRuntime } from '@wireloom/primitives';
import { CommandsTab } from './commands-tab';
import { ElementsTab } from './elements-tab';
import { FlowRecorder } from './flow-recorder';
import { FrameMeter } from './frame-meter';
import { InputTab } from './input-tab';
import { LogTab } from './log-tab';
import { look } from './look';
import { PerformanceTab } from './performance-tab';
import { ViewportTab } from './viewport-tab';

const tabs = ['Nodes', 'Edges', 'Viewport', 'Log', 'Input', 'Commands', 'Performance'] as const;
type Tab = (typeof tabs)[number];

/** For the ids that join a tab and its content. */
let workbenches = 0;

/**
 * What an open panel shows. It is made when the panel is opened and takes all it has registered along when it is
 * closed. Only the tab that is shown exists.
 *
 * @internal
 */
@Component({
  selector: 'wl-devtools-workbench',
  imports: [CommandsTab, ElementsTab, InputTab, LogTab, PerformanceTab, ViewportTab],
  encapsulation: ViewEncapsulation.None,
  host: { '[style]': 'look.box' },
  template: `
    <div role="tablist" aria-label="Developer tools" [style]="look.tabs">
      @for (name of tabs; track name) {
        <button
          #tabButton
          type="button"
          role="tab"
          [id]="id + name"
          [style]="name === tab() ? look.chosenTab : look.tab"
          [attr.aria-selected]="name === tab()"
          [attr.aria-controls]="name === tab() ? id : null"
          [tabIndex]="name === tab() ? 0 : -1"
          (click)="tab.set(name)"
          (keydown)="move($event)"
        >
          {{ name }}
        </button>
      }
    </div>
    <div role="tabpanel" tabindex="0" [id]="id" [attr.aria-labelledby]="id + tab()" [style]="look.content">
      @switch (tab()) {
        @case ('Nodes') {
          <wl-devtools-elements kind="node" [runtime]="runtime" (showLog)="showLog($event)" />
        }
        @case ('Edges') {
          <wl-devtools-elements kind="edge" [runtime]="runtime" (showLog)="showLog($event)" />
        }
        @case ('Viewport') {
          <wl-devtools-viewport [runtime]="runtime" />
        }
        @case ('Log') {
          <wl-devtools-log [recorder]="recorder" [(element)]="logged" />
        }
        @case ('Input') {
          <wl-devtools-input [runtime]="runtime" [recorder]="recorder" />
        }
        @case ('Commands') {
          <wl-devtools-commands [runtime]="runtime" />
        }
        @case ('Performance') {
          <wl-devtools-performance [meter]="meter" [(overlay)]="overlay" />
        }
      }
    </div>
    <ng-template #overFlow>
      <div data-wl-devtools-overlay aria-hidden="true" [style]="look.overlay">{{ overlayText() }}</div>
    </ng-template>
  `,
})
export class Workbench {
  protected readonly look = look;
  protected readonly tabs = tabs;
  protected readonly id = `wl-devtools-${String((workbenches += 1))}-`;
  protected readonly runtime = injectFlowRuntime();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly recorder = new FlowRecorder(this.runtime, (target) =>
    this.element.contains(target as Node | null),
  );
  protected readonly meter = new FrameMeter(this.runtime, this.recorder);

  protected readonly tab = signal<Tab>('Nodes');
  /** The id the log is about, empty for everything. */
  protected readonly logged = signal('');
  protected readonly overlay = signal(false);
  private readonly isMeasuring = computed(() => this.overlay() || this.tab() === 'Performance');
  protected readonly overlayText = computed(() => {
    const { rate, average, longest, last } = this.meter.numbers();
    return `${String(rate)} fps · ${average.toFixed(1)} ms, at most ${longest.toFixed(1)} ms · ${String(last.nodes)} nodes, ${String(last.edges)} edges`;
  });

  private readonly buttons = viewChildren<string, ElementRef<HTMLButtonElement>>('tabButton', { read: ElementRef });
  private readonly overFlow = viewChild.required<unknown, TemplateRef<unknown>>('overFlow', { read: TemplateRef });

  constructor() {
    const injector = inject(Injector);
    inject(DestroyRef).onDestroy(() => {
      this.recorder.stop();
    });
    effect((onCleanup) => {
      if (this.isMeasuring()) onCleanup(this.meter.start());
    });
    effect((onCleanup) => {
      if (this.overlay()) onCleanup(this.runtime.portals.add('root', { template: this.overFlow(), injector }));
    });
  }

  protected showLog(id: string): void {
    this.logged.set(id);
    this.tab.set('Log');
    this.focus('Log');
  }

  /** The keys of the tab pattern of WAI-ARIA. The panel may be outside of the flow, where no gesture hears a key. */
  protected move(event: KeyboardEvent): void {
    const at = tabs.indexOf(this.tab());
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: -1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = tabs.at(to % tabs.length) ?? 'Nodes';
    this.tab.set(next);
    this.focus(next);
  }

  private focus(tab: Tab): void {
    this.buttons()[tabs.indexOf(tab)]?.nativeElement.focus();
  }
}
