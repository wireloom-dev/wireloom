import { Directive, signal } from '@angular/core';
import type { ConnectEndEvent, Edge, Node } from '@wireloom/core';
import { GenericPage } from '../generic-page';

/** The data of both click-connect pages. The suite reads the console, so every message is exact. */
@Directive()
export abstract class ClickConnectPage extends GenericPage {
  readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Source' } },
    { id: '2', position: { x: 0, y: 150 }, data: { label: 'Target' } },
  ]);
  readonly edges = signal<Edge[]>([]);

  protected log(message: string): void {
    console.log(message);
  }

  protected logEnd({ connectionState }: ConnectEndEvent): void {
    console.log('click-connect-end', JSON.stringify(connectionState));
  }
}
