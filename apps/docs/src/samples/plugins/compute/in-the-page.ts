import { Injectable } from '@angular/core';
import { injectCompute } from '@wireloom/compute';

/** Where the servers of a site stand on a small map. Few nodes, so there is no worker. */
@Injectable()
export class SiteMap {
  private readonly compute = injectCompute();

  async place(servers: readonly string[], links: readonly (readonly [string, string])[]) {
    const { positions } = await this.compute.forceLayout({
      nodes: servers.map((id) => ({ id, width: 150, height: 40, x: 0, y: 0 })),
      edges: links.map(([source, target]) => ({ source, target })),
    });
    return new Map(positions.map(({ id, x, y }) => [id, { x, y }]));
  }
}
