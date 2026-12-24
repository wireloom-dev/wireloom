import { Component, ViewEncapsulation } from '@angular/core';
import { Wireloom, type NodeTypes } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { ServiceNode } from '../service-node';
import { services, uses } from '../services';

/**
 * A page that is nothing but a diagram, for the recipe that makes a picture on a server. The size of the flow, of the
 * nodes and of their handles is known, so the HTML of the server has the nodes and the edges in it.
 */
@Component({
  selector: 'app-export-server',
  imports: [Background, Wireloom],
  template: `<wire-loom
    style="width: 1200px; height: 480px"
    [width]="1200"
    [height]="480"
    fitView
    [nodeTypes]="nodeTypes"
    [defaultNodes]="services"
    [defaultEdges]="uses"
    ><wl-background
  /></wire-loom>`,
  styleUrl: '../export.css',
  encapsulation: ViewEncapsulation.None,
})
export default class ExportServer {
  protected readonly nodeTypes: NodeTypes = { service: ServiceNode };
  protected readonly services = services().slice(0, 4);
  protected readonly uses = uses().slice(0, 4);
}
