import { Component, declareExperimentalWebMcpTool, DOCUMENT, inject, Injector, REQUEST, signal } from '@angular/core';
import { A2uiPage } from '../a2ui/page';
import { SpikeFlow } from './flow';

/** `?binding=angular&flows=2&prefix=1&appTool=first` */
@Component({
  selector: 'spike-root',
  imports: [A2uiPage, SpikeFlow],
  template: `
    @if (a2ui) {
      <spike-a2ui-page />
    }
    @for (id of flows(); track id) {
      <spike-flow [flowId]="id" [binding]="binding" [prefix]="prefixed ? id + '_' : ''" />
      <button type="button" (click)="destroy(id)">Destroy {{ id }}</button>
    }
    <button type="button" (click)="registerApplicationTool()">Register application tool</button>
    <output data-testid="app">{{ appTool() }}</output>
  `,
})
export class App {
  private readonly injector = inject(Injector);
  private readonly params = new URL(inject(REQUEST, { optional: true })?.url ?? inject(DOCUMENT).location.href)
    .searchParams;
  protected readonly binding = this.params.get('binding') === 'angular' ? 'angular' : 'direct';
  protected readonly prefixed = this.params.has('prefix');
  protected readonly flows = signal(
    this.params.has('a2ui') ? [] : this.params.get('flows') === '2' ? ['one', 'two'] : ['one'],
  );
  protected readonly appTool = signal('');
  protected readonly a2ui = this.params.has('a2ui');

  constructor() {
    // In the constructor, so before the flow's `afterNextRender`; Angular's function does nothing on the server.
    if (this.params.get('appTool') === 'first') void this.registerApplicationTool();
  }

  protected destroy(id: string): void {
    this.flows.update((all) => all.filter((flow) => flow !== id));
  }

  /** What an application does with Angular's own function, under a name the library also uses. */
  protected async registerApplicationTool(): Promise<void> {
    try {
      await declareExperimentalWebMcpTool(
        { name: 'graph_describe', description: 'Application tool.', execute: () => 'application' },
        this.injector,
      );
      this.appTool.set('application tool registered');
    } catch (error) {
      this.appTool.set(`application tool refused: ${(error as Error).message}`);
    }
  }
}
